import { validateHotspotRegistry, type HotspotDefinition } from '../model/hotspot';

export const HOTSPOT_IDENTIFIERS = Object.freeze({
  character: 'character',
  deskComputer: 'desk-computer',
  arcade: 'arcade',
  basketball: 'basketball',
  chess: 'chess',
} as const);

const hotspotCandidates = [
  {
    id: HOTSPOT_IDENTIFIERS.character,
    label: 'Meet the portfolio owner',
    // Source pixels: x 1415..1672, y 540..766 (person and bean bag).
    bounds: { x: 0.846, y: 0.574, width: 0.154, height: 0.24 },
    target: { kind: 'open-character' },
    availability: 'available',
  },
  {
    id: HOTSPOT_IDENTIFIERS.deskComputer,
    label: 'View projects on the desk computer',
    // Source pixels: x 1189..1263, y 489..558 (CRT monitor and bezel).
    bounds: { x: 0.711, y: 0.52, width: 0.044, height: 0.073 },
    target: { kind: 'focus-projects', viewId: 'monitor' },
    availability: 'available',
  },
  {
    id: HOTSPOT_IDENTIFIERS.arcade,
    label: 'Browse user-created arcade games',
    // Source pixels: x 527..666, y 387..658 (GAME ZONE cabinet and screen).
    bounds: { x: 0.315, y: 0.411, width: 0.083, height: 0.288 },
    target: { kind: 'focus-arcade', viewId: 'arcade-screen' },
    availability: 'available',
  },
  {
    id: HOTSPOT_IDENTIFIERS.basketball,
    label: 'Play the basketball game',
    // Source pixels: x 804..968, y 218..363 (backboard, rim, and net).
    bounds: { x: 0.481, y: 0.232, width: 0.098, height: 0.154 },
    target: { kind: 'open-basketball' },
    availability: 'available',
  },
  {
    id: HOTSPOT_IDENTIFIERS.chess,
    label: 'Chess interaction planned',
    // Source pixels: x 1264..1440, y 649..703 (board and pieces).
    bounds: { x: 0.756, y: 0.69, width: 0.105, height: 0.057 },
    target: { kind: 'open-placeholder', messageKey: 'chess-planned' },
    availability: 'placeholder',
  },
] as const;

const validation = validateHotspotRegistry(hotspotCandidates);

if (!validation.ok) {
  throw new Error(`Invalid hotspot registry: ${JSON.stringify(validation.error)}`);
}

export const hotspotRegistry: readonly HotspotDefinition[] = validation.value;
