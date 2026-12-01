import type { SceneId } from 'common/animatedThemes'
import type { Ctx, Scene } from '../paint'
import { autumn, meadow, sakura, seaside } from './day'
import { rain, sunbeam, teaLamp } from './indoor'
import { aurora, fireflies, rooftop, snowCabin, starfall } from './night'

export const SCENES: Readonly<Record<SceneId, (ctx: Ctx) => Scene>> = {
  starfall,
  meadow,
  seaside,
  rain,
  fireflies,
  teaLamp,
  snowCabin,
  sakura,
  autumn,
  aurora,
  sunbeam,
  rooftop
}
