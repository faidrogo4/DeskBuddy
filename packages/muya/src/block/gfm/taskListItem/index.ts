import type { Muya } from '../../../muya';
import type { ITaskListItemMeta, ITaskListItemState } from '../../../state/types';
import type { TBlockPath } from '../../types';
import { CLASS_NAMES } from '../../../config';
import { mixins } from '../../../utils';
import { LinkedList } from '../../base/linkedList/linkedList';
import Parent from '../../base/parent';
import IContainerQueryBlock from '../../mixins/containerQueryBlock';
import { ScrollPage } from '../../scrollPage';

@mixins(IContainerQueryBlock)
class TaskListItem extends Parent {
    override children: LinkedList<Parent> = new LinkedList();

    meta: ITaskListItemMeta;

    static override blockName = 'task-list-item';

    static create(muya: Muya, state: ITaskListItemState) {
        const listItem = new TaskListItem(muya, state);

        listItem.appendAttachment(
            ScrollPage.loadBlock('task-list-checkbox').create(muya, state.meta),
        );

        listItem.append(
            ...state.children.map(child =>
                ScrollPage.loadBlock(child.name).create(muya, child),
            ),
        );

        return listItem;
    }

    override get path(): TBlockPath {
        const { path: pPath } = this.parent!;
        const offset = this.parent!.offset(this);

        return [...pPath, offset, 'children'];
    }

    get checked() {
        return this.meta.checked;
    }

    set checked(checked) {
        const oldCheckStatus = this.meta.checked;

        if (checked !== oldCheckStatus) {
            this.meta.checked = checked;
            const { path } = this;
            path.pop();
            path.push('meta', 'checked');

            this.jsonState.replaceOperation(path, oldCheckStatus, checked);
        }
    }

    get closed() {
        return !!this.meta.closed;
    }

    /**
     * Reopen a closed-out item as an ordinary unchecked one. The document is
     * replaced as one undo step (`Muya.replaceContent`), which also redraws the
     * item without its closed styling.
     */
    reopen() {
        if (!this.meta.closed)
            return;

        // Pending keystrokes must reach the json state before it is copied.
        this.muya.flush();
        const path = this.path;
        path.pop(); // `children`
        const state = this.jsonState.getState();
        let node: unknown = state;
        for (const key of path)
            node = (node as Record<string | number, unknown>)[key];

        const meta = (node as ITaskListItemState).meta;
        delete meta.closed;
        meta.checked = false;
        this.muya.replaceContent(state);
    }

    constructor(muya: Muya, { meta }: ITaskListItemState) {
        super(muya);
        this.tagName = 'li';
        this.meta = meta;
        this.classList = [CLASS_NAMES.MU_TASK_LIST_ITEM];
        if (meta.closed)
            this.classList.push(CLASS_NAMES.MU_TASK_LIST_ITEM_CLOSED);
        this.createDomNode();
    }

    override getState(): ITaskListItemState {
        const state: ITaskListItemState = {
            name: 'task-list-item',
            meta: { ...this.meta },
            children: this.children.map(child => child.getState()),
        };

        return state;
    }
}

export default TaskListItem;
