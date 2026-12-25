import { useRef, type MouseEvent, type PointerEvent } from 'react';

import type { HotspotDefinition, HotspotTarget } from '../features/scene/model/hotspot';
import type {
  ActiveExperience,
  InputMethod,
  SceneTransition,
} from '../features/scene/model/sceneTypes';
import type { HotspotActivationHandler } from '../features/scene/components/HotspotOverlay';

type ChromeTarget = Extract<
  HotspotTarget,
  | { kind: 'open-character' }
  | { kind: 'focus-projects' }
  | { kind: 'focus-arcade' }
  | { kind: 'open-basketball' }
>;

type ChromeHotspot = HotspotDefinition & Readonly<{ target: ChromeTarget }>;

const CONTROL_LABELS: Readonly<Record<ChromeTarget['kind'], string>> = {
  'open-character': 'About',
  'focus-projects': 'Computer',
  'focus-arcade': 'Arcade',
  'open-basketball': 'Basketball',
};

const isChromeHotspot = (hotspot: HotspotDefinition): hotspot is ChromeHotspot =>
  hotspot.target.kind === 'open-character' ||
  hotspot.target.kind === 'focus-projects' ||
  hotspot.target.kind === 'focus-arcade' ||
  hotspot.target.kind === 'open-basketball';

const effectiveExperienceKind = (
  activeExperience: ActiveExperience,
  transition: SceneTransition,
): ActiveExperience['kind'] =>
  activeExperience.kind === 'none' && transition.kind === 'pending'
    ? transition.experience.kind
    : activeExperience.kind;

const isTargetActive = (
  target: ChromeTarget,
  activeExperience: ActiveExperience,
  transition: SceneTransition,
): boolean => {
  const experienceKind = effectiveExperienceKind(activeExperience, transition);

  switch (target.kind) {
    case 'open-character':
      return experienceKind === 'character';
    case 'focus-projects':
      return experienceKind === 'computer';
    case 'focus-arcade':
      return experienceKind === 'arcade';
    case 'open-basketball':
      return experienceKind === 'basketball';
  }
};

const inputMethodFromPointer = (event: PointerEvent<HTMLButtonElement>): InputMethod =>
  event.pointerType === 'touch' ? 'touch' : 'pointer';

export type PortfolioChromeProps = Readonly<{
  registry: readonly HotspotDefinition[];
  activeExperience: ActiveExperience;
  transition: SceneTransition;
  onActivate: HotspotActivationHandler;
}>;

/** Persistent shortcuts backed by the same typed hotspot dispatch as the room overlay. */
export function PortfolioChrome({
  registry,
  activeExperience,
  transition,
  onActivate,
}: PortfolioChromeProps) {
  const lastPointerMethod = useRef<InputMethod>('pointer');
  const chromeHotspots = registry.filter(isChromeHotspot);

  const handleClick = (
    event: MouseEvent<HTMLButtonElement>,
    hotspot: ChromeHotspot,
  ) => {
    const method = event.detail === 0 ? 'keyboard' : lastPointerMethod.current;
    onActivate(hotspot.id, method);
  };

  return (
    <header className="portfolio-chrome">
      <div className="portfolio-chrome__brand" aria-label="Basement portfolio home">
        slendercave.
      </div>
      <nav className="portfolio-chrome__navigation" aria-label="Portfolio experiences">
        {chromeHotspots.map((hotspot) => (
          <button
            key={hotspot.id}
            type="button"
            className="portfolio-chrome__control"
            aria-label={hotspot.label}
            aria-pressed={isTargetActive(hotspot.target, activeExperience, transition)}
            disabled={hotspot.availability === 'disabled'}
            data-hotspot-id={hotspot.id}
            onPointerDown={(event) => {
              lastPointerMethod.current = inputMethodFromPointer(event);
            }}
            onClick={(event) => handleClick(event, hotspot)}
          >
            {CONTROL_LABELS[hotspot.target.kind]}
          </button>
        ))}
      </nav>
    </header>
  );
}
