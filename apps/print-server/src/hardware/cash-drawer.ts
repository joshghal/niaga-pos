import { COMMANDS } from '../printer/esc-pos';

export function openDrawerCommand(): string {
  return COMMANDS.DRAWER_PULSE;
}
