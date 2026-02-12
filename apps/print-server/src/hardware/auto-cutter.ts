import { COMMANDS } from '../printer/esc-pos';

export function cutCommand(partial = true): string {
  return partial ? COMMANDS.PARTIAL_CUT : COMMANDS.CUT;
}
