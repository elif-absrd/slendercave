import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { hotspotRegistry } from '../../scene/data/hotspotRegistry';
import { FocusRestoration } from '../components/FocusRestoration';
import { FocusRegistryProvider } from '../components/FocusRegistryProvider';
import { useFocusRegistry } from './focusRegistry';

const character = hotspotRegistry[0];
const basketball = hotspotRegistry[3];
if (character === undefined || basketball === undefined) {
  throw new Error('Missing hotspot registry fixtures.');
}
const characterId = character.id;
const basketballId = basketball.id;

function FocusHarness() {
  const { registerFallback, registerHotspot } = useFocusRegistry();
  const [restoreId, setRestoreId] = useState<typeof characterId | null>(null);

  return (
    <>
      <h1 ref={registerFallback} tabIndex={-1}>Scene heading</h1>
      <button
        ref={(element) => registerHotspot(characterId, element)}
        type="button"
      >
        Character hotspot
      </button>
      <button
        type="button"
        onClick={() => setRestoreId(characterId)}
      >
        Restore character
      </button>
      <button
        type="button"
        onClick={() => setRestoreId(basketballId)}
      >
        Restore missing invoker
      </button>
      <FocusRestoration hotspotId={restoreId} experienceOpen={false} />
    </>
  );
}

describe('FocusRegistryProvider', () => {
  it('restores focus to the registered invoking hotspot after commit', async () => {
    render(
      <FocusRegistryProvider>
        <FocusHarness />
      </FocusRegistryProvider>,
    );

    act(() => screen.getByRole('button', { name: 'Restore character' }).click());

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Character hotspot' })).toHaveFocus();
    });
  });

  it('uses the documented scene-heading fallback when the invoker is unavailable', async () => {
    render(
      <FocusRegistryProvider>
        <FocusHarness />
      </FocusRegistryProvider>,
    );

    act(() => screen.getByRole('button', { name: 'Restore missing invoker' }).click());

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Scene heading' })).toHaveFocus();
    });
  });
});
