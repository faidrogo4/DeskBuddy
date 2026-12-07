<template>
  <div class="editor-tabs">
    <div
      ref="tabContainer"
      class="scrollable-tabs"
    >
      <ul
        ref="tabDropContainer"
        class="tabs-container"
      >
        <!-- One flat keyed list: dragula moves these <li>s directly, so group
             chips must be siblings of the tabs rather than Vue fragments. -->
        <li
          v-for="item of stripItems"
          v-show="item.kind === 'chip' || !item.group?.collapsed"
          :key="item.key"
          :title="item.kind === 'chip' ? chipTitle(item.group) : item.file.pathname"
          :class="
            item.kind === 'chip'
              ? ['tab-group-chip', { collapsed: item.group.collapsed }]
              : {
                active: currentFile?.id === item.file.id,
                unsaved: !item.file.isSaved,
                'in-group': !!item.group,
                'group-end': item.groupEnd
              }
          "
          :style="item.group ? { '--group-color': TAB_GROUP_HEX[item.group.color], '--group-text': readableOn(TAB_GROUP_HEX[item.group.color]) } : undefined"
          :data-id="item.kind === 'tab' ? item.file.id : undefined"
          :data-group-id="item.kind === 'chip' ? item.group.id : undefined"
          @click.stop="item.kind === 'chip' ? toggleGroup(item.group) : selectFile(item.file)"
          @click.middle="item.kind === 'tab' && closeTab(item.file.id)"
          @dblclick.stop="item.kind === 'chip' && openGroupEditor(item.group.id)"
          @contextmenu.prevent="
            item.kind === 'chip' ? openGroupEditor(item.group.id) : handleContextMenu($event, item.file)
          "
        >
          <template v-if="item.kind === 'chip'">
            <span
              v-if="item.group.name"
              class="chip-name"
            >{{ item.group.name }}</span>
            <span
              v-else
              class="chip-dot"
            />
            <span
              v-if="item.group.collapsed"
              class="chip-count"
            >{{ item.count }}</span>
          </template>
          <template v-else>
            <span>{{ item.file.filename }}</span>
            <el-icon
              v-if="hasSchedule(item.file)"
              class="schedule-icon"
              :size="12"
              :title="t('autoSaveSchedule.tabIndicator')"
              @click.stop="bus.emit('TABS::auto-save-schedule', item.file.id)"
            >
              <Timer />
            </el-icon>
            <span class="unsaved-dot" />
            <el-icon
              class="close-icon"
              :size="12"
              @click.stop="removeFileInTab(item.file)"
            >
              <Close />
            </el-icon>
          </template>
        </li>
      </ul>
    </div>
    <div
      class="new-file"
      @click.stop="newFile()"
    >
      <el-icon :size="16">
        <Plus />
      </el-icon>
    </div>
    <tab-group-editor
      v-if="editingGroup && editingAnchor"
      :key="editingGroup.id"
      :group="editingGroup"
      :anchor="editingAnchor"
      @close="closeGroupEditor"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { storeToRefs } from 'pinia'
import autoScroll from 'dom-autoscroller'
import dragula from 'dragula'
import { Plus, Close, Timer } from '@element-plus/icons-vue'
import { showContextMenu } from '../../contextMenu/tabs'
import bus from '../../bus'
import type { IFileState } from '@shared/types/files'
import { TAB_GROUP_HEX, type TabGroup } from '@/store/tabGroups'
import { readableOn } from '@/util/themeCustomization'
import TabGroupEditor from './TabGroupEditor.vue'

const editorStore = useEditorStore()
const layoutStore = useLayoutStore()
const preferencesStore = usePreferencesStore()

const { currentFile, tabs, tabGroups, tabGroupOf } = storeToRefs(editorStore)
const { t } = useI18n()

const hasSchedule = (file: IFileState): boolean =>
  !!file.pathname && !!preferencesStore.autoSaveSchedules?.[file.pathname]

type StripItem =
  | { kind: 'chip'; key: string; group: TabGroup; count: number }
  | { kind: 'tab'; key: string; file: IFileState; group: TabGroup | null; groupEnd: boolean }

// Tabs in order, with a chip ahead of each group's first tab. The store keeps
// each group's tabs contiguous, so a group starts wherever the group changes.
const stripItems = computed<StripItem[]>(() => {
  const groupsById = new Map(tabGroups.value.map((group) => [group.id, group]))
  const groupOf = (file: IFileState | undefined): TabGroup | null =>
    (file && groupsById.get(tabGroupOf.value[file.id] ?? '')) ?? null
  const items: StripItem[] = []
  tabs.value.forEach((file, index) => {
    const group = groupOf(file)
    if (group && groupOf(tabs.value[index - 1]) !== group) {
      const count = tabs.value.filter((tab) => tabGroupOf.value[tab.id] === group.id).length
      items.push({ kind: 'chip', key: `group-${group.id}`, group, count })
    }
    items.push({
      kind: 'tab',
      key: file.id,
      file,
      group,
      groupEnd: !!group && groupOf(tabs.value[index + 1]) !== group
    })
  })
  return items
})

const chipTitle = (group: TabGroup): string =>
  `${group.name || t('tabGroups.unnamed', { color: t(`tabGroups.colors.${group.color}`) })} · ${t(
    group.collapsed ? 'tabGroups.expand' : 'tabGroups.collapse'
  )}`

const toggleGroup = (group: TabGroup): void => {
  editorStore.SET_TAB_GROUP_COLLAPSED({ id: group.id, collapsed: !group.collapsed })
}

const editingGroupId = ref<string | null>(null)
const editingAnchor = ref<DOMRect | null>(null)
const editingGroup = computed(() => tabGroups.value.find((group) => group.id === editingGroupId.value) ?? null)

const openGroupEditor = (groupId: unknown): void => {
  if (typeof groupId !== 'string') return
  nextTick(() => {
    const chip = tabDropContainer.value?.querySelector<HTMLElement>(`[data-group-id="${groupId}"]`)
    if (!chip) return
    chip.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    editingAnchor.value = chip.getBoundingClientRect()
    editingGroupId.value = groupId
  })
}

const closeGroupEditor = (): void => {
  editingGroupId.value = null
  editingAnchor.value = null
}

// Closing tabs can empty a group; tidy up whenever the set of open tabs changes.
// Keyed on the id list so rearranging (same ids) does not retrigger itself.
watch(
  () => tabs.value.map((tab) => tab.id).join('|'),
  () => editorStore.ARRANGE_TAB_GROUPS()
)

// Reaching a tab inside a collapsed group (keyboard, sidebar) expands it.
watch(
  () => currentFile.value?.id,
  (id) => {
    const group = tabGroups.value.find((item) => item.id === tabGroupOf.value[id ?? ''])
    if (group?.collapsed) editorStore.SET_TAB_GROUP_COLLAPSED({ id: group.id, collapsed: false })
  }
)

interface AutoScroller {
  readonly down: boolean
  destroy: (forceCleanAnimation?: boolean) => void
}

// Pointer travel, in CSS pixels, that separates a click from a tab drag.
// Matches the platform drag thresholds (Blink 3px, Win32 SM_CXDRAG 4px) with a
// little slack for trackpad drift.
const DRAG_THRESHOLD_PX = 5

const tabContainer = ref<HTMLElement | null>(null)
const tabDropContainer = ref<HTMLElement | null>(null)
let autoScroller: AutoScroller | null = null
let drake: dragula.Drake | null = null

// Computed properties

// Methods incorporated from tabsMixins
const selectFile = (file: IFileState) => {
  if (file.id !== currentFile.value?.id) {
    editorStore.UPDATE_CURRENT_FILE(file)
  }
}

const removeFileInTab = (file: IFileState) => {
  const { isSaved } = file
  if (isSaved) {
    editorStore.FORCE_CLOSE_TAB(file)
  } else {
    editorStore.CLOSE_UNSAVED_TAB(file)
  }
}

// Original methods
const newFile = () => {
  editorStore.NEW_UNTITLED_TAB({})
}

// Keep the active tab visible when the selection changes by something other
// than a direct click on a visible tab (keyboard cycle, switch-by-index, open
// from the sidebar): the strip has `overflow: hidden` and only scrolls on the
// wheel, so an off-screen tab would otherwise stay hidden (#3958).
const scrollActiveTabIntoView = () => {
  const container = tabContainer.value
  if (!container) return
  const activeTab = container.querySelector<HTMLElement>('li.active')
  if (!activeTab) return

  const containerRect = container.getBoundingClientRect()
  const tabRect = activeTab.getBoundingClientRect()
  if (tabRect.left < containerRect.left) {
    container.scrollLeft -= containerRect.left - tabRect.left
  } else if (tabRect.right > containerRect.right) {
    container.scrollLeft += tabRect.right - containerRect.right
  }
}

const handleTabScroll = (event: WheelEvent) => {
  // Use mouse wheel value first but prioritize X value more (e.g. touchpad input).
  let delta = event.deltaY
  if (event.deltaX !== 0) {
    delta = event.deltaX
  }

  const tabsEl = tabContainer.value
  if (!tabsEl) return
  const newLeft = Math.max(0, Math.min(tabsEl.scrollLeft + delta, tabsEl.scrollWidth))
  tabsEl.scrollLeft = newLeft
}

const closeTab = (tabId: unknown) => {
  const tab = tabs.value.find((f) => f.id === tabId)
  if (tab) {
    editorStore.CLOSE_TAB(tab)
  }
}

const closeOthers = (tabId: unknown) => {
  const tab = tabs.value.find((f) => f.id === tabId)
  if (tab) {
    editorStore.CLOSE_OTHER_TABS(tab)
  }
}

const closeSaved = () => {
  editorStore.CLOSE_SAVED_TABS()
}

const closeAll = () => {
  editorStore.CLOSE_ALL_TABS()
}

const changeMaxWidth = (width: unknown) => {
  layoutStore.CHANGE_SIDE_BAR_WIDTH(width as number)
}

const rename = (tabId: unknown) => {
  const tab = tabs.value.find((f) => f.id === tabId)
  if (tab && tab.pathname) {
    editorStore.RENAME_FILE(tab)
  }
}

const copyPath = (tabId: unknown) => {
  const tab = tabs.value.find((f) => f.id === tabId)
  if (tab && tab.pathname) {
    window.electron.clipboard.writeText(tab.pathname)
  }
}

const showInFolder = (tabId: unknown) => {
  const tab = tabs.value.find((f) => f.id === tabId)
  if (tab && tab.pathname) {
    window.electron.shell.showItemInFolder(tab.pathname)
  }
}

/**
 * The open group a dropped tab would sit inside on one side: a tab's own
 * group, or a chip's group when the tab lands just after that chip. A chip on
 * the right begins a different group, and collapsed groups never take drops.
 */
const neighborGroup = (node: Element | null, side: 'prev' | 'next'): string | null => {
  let current = node
  while (current && current.classList.contains('gu-mirror')) {
    current = side === 'prev' ? current.previousElementSibling : current.nextElementSibling
  }
  if (!current) return null
  const groupId = current.classList.contains('tab-group-chip')
    ? side === 'prev'
      ? current.getAttribute('data-group-id')
      : null
    : tabGroupOf.value[current.getAttribute('data-id') ?? '']
  const group = tabGroups.value.find((item) => item.id === groupId)
  return group && !group.collapsed ? group.id : null
}

const handleContextMenu = (event: MouseEvent, tab: IFileState) => {
  if (tab.id) {
    showContextMenu(event, tab)
  }
}

watch(
  () => currentFile.value?.id,
  () => {
    nextTick(scrollActiveTabIntoView)
  }
)

onMounted(() => {
  bus.on('TABS::close-this', closeTab)
  bus.on('TABS::close-others', closeOthers)
  bus.on('TABS::close-saved', closeSaved)
  bus.on('TABS::close-all', closeAll)
  bus.on('TABS::rename', rename)
  bus.on('TABS::copy-path', copyPath)
  bus.on('TABS::show-in-folder', showInFolder)
  bus.on('TABS::edit-group', openGroupEditor)
  bus.on('EDITOR_TABS::change-max-width', changeMaxWidth)

  const tabsEl = tabContainer.value
  if (!tabsEl || !tabDropContainer.value) return

  // Allow to scroll through the tabs by mouse wheel or touchpad.
  tabsEl.addEventListener('wheel', handleTabScroll)

  // Allow tab drag and drop to reorder tabs.
  drake = dragula([tabDropContainer.value], {
    direction: 'horizontal',
    revertOnSpill: true,
    mirrorContainer: tabDropContainer.value,
    ignoreInputTextSelection: false,
    // dragula's own default is 0, i.e. a single pixel of pointer drift between
    // press and release turns a click into a drag. The drag then swallows the
    // `click` entirely — its mirror element takes the mouseup and is removed
    // before the browser can retarget — so `selectFile` never runs and the tab
    // refuses to activate (#4895). Require a deliberate movement instead.
    slideFactorX: DRAG_THRESHOLD_PX,
    slideFactorY: DRAG_THRESHOLD_PX,
    moves: (el) => !el?.classList.contains('tab-group-chip')
  }).on('drop', (el, _target, _source, sibling) => {
    // Current tab that was dropped and need to be reordered.
    const droppedId = el?.getAttribute('data-id')
    // The next element may be a tab, a group chip, the drag mirror, or null at
    // the end. A chip stands for the first tab of its group.
    const nextTab =
      sibling && sibling.classList.contains('tab-group-chip')
        ? sibling.nextElementSibling
        : sibling
    const nextTabId = nextTab ? nextTab.getAttribute('data-id') : null
    const isLastTab = !nextTab || nextTab.classList.contains('gu-mirror')
    if (!droppedId || (nextTab && !isLastTab && !nextTabId)) {
      console.error('Tab reorder error: invalid tab IDs')
      return
    }

    const prevGroup = neighborGroup(el.previousElementSibling, 'prev')
    const nextGroup = neighborGroup(sibling, 'next')

    editorStore.EXCHANGE_TABS_BY_ID({
      fromId: droppedId,
      toId: isLastTab ? null : nextTabId
    })
    editorStore.SETTLE_DROPPED_TAB({ tabId: droppedId, prevGroup, nextGroup })
  })

  // Scroll when dragging a tab to the beginning or end of the tab container.
  autoScroller = autoScroll([tabsEl], {
    margin: 20,
    maxSpeed: 6,
    scrollWhenOutside: false,
    autoScroll: () => {
      return autoScroller!.down && drake?.dragging
    }
  })
})

onBeforeUnmount(() => {
  const tabsEl = tabContainer.value
  if (tabsEl) {
    tabsEl.removeEventListener('wheel', handleTabScroll)
  }

  if (autoScroller) {
    // Force destroy
    autoScroller.destroy(true)
  }
  if (drake) {
    drake.destroy()
  }

  // Remove event listeners
  bus.off('TABS::close-this', closeTab)
  bus.off('TABS::close-others', closeOthers)
  bus.off('TABS::close-saved', closeSaved)
  bus.off('TABS::close-all', closeAll)
  bus.off('TABS::rename', rename)
  bus.off('TABS::copy-path', copyPath)
  bus.off('TABS::show-in-folder', showInFolder)
  bus.off('TABS::edit-group', openGroupEditor)
  bus.off('EDITOR_TABS::change-max-width', changeMaxWidth)
})
</script>

<style scoped>
.close-icon {
  cursor: pointer;
  transition: opacity 0.15s ease-in-out;
}

.close-icon:hover {
  color: var(--focusColor);
}

.schedule-icon {
  margin-left: 4px;
  cursor: pointer;
  opacity: 0.6;
}

.schedule-icon:hover {
  opacity: 1;
  color: var(--focusColor);
}

.editor-tabs {
  position: relative;
  display: flex;
  flex-direction: row;
  height: 28px;
  user-select: none;
  box-shadow: 0px 0px 9px 2px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  &:hover > .new-file {
    opacity: 1 !important;
  }
}
.scrollable-tabs {
  flex: 0 1 auto;
  height: 28px;
  overflow: hidden;
}
.tabs-container {
  min-width: min-content;
  list-style: none;
  margin: 0;
  padding: 0;
  height: 28px;
  position: relative;
  display: flex;
  flex-direction: row;
  overflow-y: hidden;
  z-index: 2;
  &::-webkit-scrollbar:horizontal {
    display: none;
  }
  & > li {
    transition: all 0.15s ease-in-out;
    position: relative;
    padding: 0 8px;
    color: var(--editorColor50);
    font-size: 12px;
    line-height: 28px;
    height: 28px;
    max-width: 280px;
    display: flex;
    align-items: center;
    &[aria-grabbed='true'] {
      color: var(--editorColor30) !important;
    }
    & > .close-icon {
      opacity: 0;
    }
    &:focus {
      outline: none;
    }
    &:hover {
      background: var(--floatBgColor) !important;
    }
    &:hover > .close-icon {
      opacity: 1;
    }
    &:hover > .unsaved-dot {
      display: none;
    }
    & > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      margin-right: 3px;
    }
    & > .unsaved-dot {
      display: none;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--themeColor);
      flex-shrink: 0;
    }
  }
  & > li.unsaved:not(.active) {
    & > .close-icon {
      opacity: 0;
    }
    & > .unsaved-dot {
      display: block;
    }
    &:hover > .close-icon {
      opacity: 1;
    }
    &:hover > .unsaved-dot {
      display: none;
    }
  }
  & > li.active {
    background: var(--itemBgColor);
    z-index: 3;
    &:after {
      content: '';
      position: absolute;
      left: 0;
      bottom: 0;
      right: 0;
      height: 2px;
      background: var(--themeColor);
    }
    & > .close-icon {
      opacity: 1;
    }
    & > .unsaved-dot {
      display: none;
    }
  }
}
.editor-tabs > .new-file {
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  border-right: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-around;
  cursor: pointer;
  color: var(--editorColor50);
  opacity: 0;
  &.always-visible {
    opacity: 1;
  }
}

.editor-tabs > .new-file:hover {
  transition: all 0.15s ease-in-out;
  & > svg {
    fill: var(--focusColor);
  }
}

/* Tab groups: a chip in the group's color, then a matching line across its tabs. */
.tabs-container > li.tab-group-chip {
  margin: 0 2px 0 6px;
  padding: 0;
  cursor: pointer;
  &:hover {
    background: transparent !important;
  }
  & > .chip-name,
  & > .chip-dot {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 8px;
    border-radius: 9px;
    background: var(--group-color);
    color: var(--group-text);
    font-size: 11px;
    font-weight: 600;
    line-height: 18px;
    max-width: 140px;
    margin-right: 0;
  }
  & > .chip-dot {
    width: 10px;
    height: 10px;
    padding: 0;
    border-radius: 50%;
  }
  & > .chip-count {
    margin-left: 4px;
    margin-right: 0;
    font-size: 11px;
    color: var(--editorColor50);
  }
}
.tabs-container > li.in-group::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  background: var(--group-color);
}
.tabs-container > li.group-end {
  margin-right: 6px;
}

/* dragula effects */
.gu-mirror {
  position: fixed !important;
  margin: 0 !important;
  z-index: 9999 !important;
  opacity: 0.8;
  cursor: grabbing;
}
.gu-hide {
  display: none !important;
}
.gu-unselectable {
  user-select: none !important;
}
.gu-transit {
  opacity: 0.2;
}
</style>
