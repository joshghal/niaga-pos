const ESC = '\x1B';
const GS = '\x1D';

export const COMMANDS = {
  INIT: `${ESC}@`,
  BOLD_ON: `${ESC}E\x01`,
  BOLD_OFF: `${ESC}E\x00`,
  WIDE_ON: `${ESC}W\x01`,
  WIDE_OFF: `${ESC}W\x00`,
  CONDENSED_ON: '\x0F',
  CONDENSED_OFF: '\x12',
  ALIGN_LEFT: `${ESC}a\x00`,
  ALIGN_CENTER: `${ESC}a\x01`,
  ALIGN_RIGHT: `${ESC}a\x02`,
  LINE_FEED: '\n',
  DRAWER_PULSE: `${ESC}p\x00\x14\x14`,
  CUT: `${GS}V\x00`,
  PARTIAL_CUT: `${GS}V\x01`,
  DBL_HEIGHT_ON: `${ESC}!\x10`,
  DBL_HEIGHT_OFF: `${ESC}!\x00`,
  FONT_A: `${ESC}M\x00`, // 12x24
  FONT_B: `${ESC}M\x01`, // 9x17
};

export class EscPosBuilder {
  private buffer: string[] = [];

  init(): this {
    this.buffer.push(COMMANDS.INIT);
    return this;
  }

  text(content: string): this {
    this.buffer.push(content);
    return this;
  }

  newLine(count = 1): this {
    for (let i = 0; i < count; i++) {
      this.buffer.push(COMMANDS.LINE_FEED);
    }
    return this;
  }

  bold(on: boolean): this {
    this.buffer.push(on ? COMMANDS.BOLD_ON : COMMANDS.BOLD_OFF);
    return this;
  }

  wide(on: boolean): this {
    this.buffer.push(on ? COMMANDS.WIDE_ON : COMMANDS.WIDE_OFF);
    return this;
  }

  align(alignment: 'left' | 'center' | 'right'): this {
    const map = {
      left: COMMANDS.ALIGN_LEFT,
      center: COMMANDS.ALIGN_CENTER,
      right: COMMANDS.ALIGN_RIGHT,
    };
    this.buffer.push(map[alignment]);
    return this;
  }

  separator(char = '=', width = 40): this {
    this.buffer.push(char.repeat(width));
    this.buffer.push(COMMANDS.LINE_FEED);
    return this;
  }

  twoColumn(left: string, right: string, width = 40): this {
    const space = width - left.length - right.length;
    this.buffer.push(left + ' '.repeat(Math.max(1, space)) + right);
    this.buffer.push(COMMANDS.LINE_FEED);
    return this;
  }

  openDrawer(): this {
    this.buffer.push(COMMANDS.DRAWER_PULSE);
    return this;
  }

  barcode(code: string, height = 80): this {
    // Set barcode height
    this.buffer.push(`${GS}h${String.fromCharCode(height)}`);
    // Set HRI position below
    this.buffer.push(`${GS}H\x02`);
    // Set barcode width
    this.buffer.push(`${GS}w\x02`);
    // Print CODE128
    this.buffer.push(`${GS}k\x49${String.fromCharCode(code.length)}${code}`);
    this.buffer.push(COMMANDS.LINE_FEED);
    return this;
  }

  cut(): this {
    this.newLine(3);
    this.buffer.push(COMMANDS.CUT);
    return this;
  }

  build(): string {
    return this.buffer.join('');
  }
}
