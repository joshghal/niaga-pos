import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

/**
 * UUID v4 regex. Also accepts the nil UUID (all zeros) just in case,
 * but rejects anything that isn't 8-4-4-4-12 hex.
 */
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Custom UUID validation pipe.
 *
 * Use on route params to ensure the value is a valid UUID before it
 * reaches the handler. Returns a clear Indonesian + English message on failure.
 *
 * @example
 * ```ts
 * @Get(':id')
 * findOne(@Param('id', ParseUuidPipe) id: string) { ... }
 * ```
 */
@Injectable()
export class ParseUuidPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (!UUID_REGEX.test(value)) {
      const paramName = metadata.data || 'parameter';
      throw new BadRequestException(
        `Nilai '${paramName}' bukan UUID yang valid / Invalid UUID: ${value}`,
      );
    }

    return value.toLowerCase();
  }
}
