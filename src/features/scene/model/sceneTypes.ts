import type { CanonicalRoute } from '../../navigation/model/routeController';
import type { HotspotId, SessionId, ShotId } from '../../shared/model';
import type { SceneViewId } from '../data/sceneConfig';

export type InputMethod = 'pointer' | 'touch' | 'keyboard';

export type SceneView =
  | Readonly<{ kind: 'room' }>
  | Readonly<{ kind: 'focused'; viewId: SceneViewId }>;

/** Screens shown inside the desk CRT. 'desktop' is the icon launcher. */
export type ComputerApp = 'desktop' | 'projects' | 'resume';

/** Games that play inside the arcade cabinet screen. */
export type ArcadeGameId = 'snake' | 'breakout' | 'bat';

export type ActiveExperience =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'character' }>
  /** `project` is the open project's slug inside the Projects app. */
  | Readonly<{ kind: 'computer'; app: ComputerApp; project?: string }>
  /** Without `game`, the cabinet shows the game list. */
  | Readonly<{ kind: 'arcade'; game?: ArcadeGameId }>
  | Readonly<{ kind: 'chess-placeholder'; messageKey: string }>
  | Readonly<{ kind: 'basketball'; sessionId: SessionId }>;

export type PendingFocusedExperience = Extract<
  ActiveExperience,
  { kind: 'computer' | 'arcade' }
>;

export type SceneTransition =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{
      kind: 'pending';
      token: number;
      viewId: SceneViewId;
      experience: PendingFocusedExperience;
    }>;

export type SceneSlice = Readonly<{
  view: SceneView;
  transition: SceneTransition;
  transitionToken: number;
}>;

export type ExperienceSlice = Readonly<{
  active: ActiveExperience;
}>;

export type NavigationFrame = Readonly<{
  view: SceneView;
  experience: ActiveExperience;
  route: CanonicalRoute;
  invokerHotspotId: HotspotId | null;
}>;

export type NavigationSlice = Readonly<{
  stack: readonly NavigationFrame[];
  focusRestoreHotspotId: HotspotId | null;
}>;

export type RequiredResourceStatus =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{
      kind: 'loading';
      attempt: number;
      completed: number;
      total?: number;
    }>
  | Readonly<{ kind: 'ready'; attempt: number }>
  | Readonly<{
      kind: 'required-error';
      attempt: number;
      resource: string;
      reason: string;
    }>;

export type ResourceSlice = Readonly<{
  required: RequiredResourceStatus;
}>;

export type OrientationMode =
  | 'pointer'
  | 'permission-required'
  | 'requesting'
  | 'active'
  | 'declined'
  | 'unavailable'
  | 'unsupported';

export type OrientationSlice = Readonly<{
  mode: OrientationMode;
}>;

export type ReducedMotionSlice = Readonly<{
  enabled: boolean;
}>;

export type BasketballSession =
  | Readonly<{ kind: 'idle' }>
  | Readonly<{
      kind: 'active';
      sessionId: SessionId;
      score: number;
      scoredShotIds: readonly ShotId[];
    }>;

export type BasketballSessionSlice = Readonly<{
  session: BasketballSession;
}>;

export type ActivationErrorCode =
  | 'unknown-hotspot'
  | 'disabled-hotspot'
  | 'experience-active';

export type ActivationError = Readonly<{
  code: ActivationErrorCode;
  hotspotId: HotspotId;
  message: string;
}>;

export type ActivationSuccess =
  | Readonly<{
      kind: 'experience-opened';
      experience: ActiveExperience;
    }>
  | Readonly<{
      kind: 'transition-started';
      token: number;
      viewId: SceneViewId;
    }>;
