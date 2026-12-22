import type { OrientationMode } from '../model/sceneTypes';

export type DeviceOrientationControlProps = Readonly<{
  mode: OrientationMode;
  onRequestAccess: () => void;
}>;

const statusMessage = (mode: OrientationMode): string => {
  switch (mode) {
    case 'active':
      return 'Motion controls are enabled for this session.';
    case 'requesting':
      return 'Waiting for motion access permission.';
    case 'declined':
      return 'Motion access was declined. You can keep using the room without it.';
    case 'unavailable':
      return 'Motion access is currently unavailable. You can keep using the room without it.';
    case 'unsupported':
      return 'Motion controls are not supported on this device. You can keep using the room without them.';
    case 'pointer':
    case 'permission-required':
      return 'Motion controls are off. Enable them to move the room by tilting your device.';
  }
};

export function DeviceOrientationControl({
  mode,
  onRequestAccess,
}: DeviceOrientationControlProps) {
  const canRequest = mode === 'pointer' || mode === 'permission-required';
  const isRequesting = mode === 'requesting';

  return (
    <section
      className="orientation-control"
      aria-label="Motion controls"
    >
      <p className="orientation-control__status" role="status" aria-live="polite">
        {statusMessage(mode)}
      </p>
      {canRequest || isRequesting ? (
        <button
          className="orientation-control__button"
          type="button"
          disabled={isRequesting}
          onClick={onRequestAccess}
        >
          {isRequesting ? 'Requesting motion access…' : 'Enable motion controls'}
        </button>
      ) : null}
    </section>
  );
}
