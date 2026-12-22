import type { ComputerApp } from '../../scene/model/sceneTypes';

export type LaunchableComputerApp = Exclude<ComputerApp, 'desktop'>;

export type ComputerAppIcon = 'folder' | 'document';

export type ComputerAppEntry = Readonly<{
  app: LaunchableComputerApp;
  label: string;
  /** Title shown in the window bar when the app is open. */
  title: string;
  icon: ComputerAppIcon;
}>;

/**
 * Icons on the CRT desktop, in display order. To add an app: add its id to
 * `ComputerApp` in sceneTypes, give it a route in routeController and the
 * store's route helpers, add an entry here and render it in ComputerContent.
 */
export const computerApps: readonly ComputerAppEntry[] = Object.freeze([
  { app: 'projects', label: 'Projects', title: 'Projects', icon: 'folder' },
  { app: 'resume', label: 'Resume', title: 'Resume', icon: 'document' },
]);

/** Total icon slots on the desktop; unused slots are shown as free space for future apps. */
export const COMPUTER_DESKTOP_SLOTS = 8;
