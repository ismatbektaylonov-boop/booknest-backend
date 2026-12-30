import { setTimeout as delay } from 'node:timers/promises';
import type { ClientSession, Connection } from 'mongoose';
import { BookingException } from './booking.rules.js';

const MAX_ATTEMPTS = 5;
const label = (error: unknown, name: string) =>
  error instanceof Error &&
  'hasErrorLabel' in error &&
  typeof error.hasErrorLabel === 'function' &&
  Boolean(error.hasErrorLabel(name));

export async function bookingTransaction<T>(
  connection: Connection,
  operation: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await connection.startSession();
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // Separate commit retries from transaction retries. An uncertain commit must
      // never run the transaction body again.
      session.startTransaction({
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
        maxCommitTimeMS: 3000,
      });
      try {
        const result = await operation(session);
        for (let commit = 0; commit < MAX_ATTEMPTS; commit++) {
          try {
            await session.commitTransaction();
            return result;
          } catch (error) {
            if (!label(error, 'UnknownTransactionCommitResult')) throw error;
            if (commit === MAX_ATTEMPTS - 1) break;
            await delay(20 * (commit + 1));
          }
        }
        throw new BookingException(
          'BOOKING_RETRY',
          'Retry this request using the same booking details',
          503,
        );
      } catch (error) {
        if (session.inTransaction()) await session.abortTransaction();
        if (!label(error, 'TransientTransactionError')) throw error;
        if (attempt < MAX_ATTEMPTS - 1) await delay(20 * (attempt + 1));
      }
    }
    throw new BookingException(
      'BOOKING_RETRY',
      'Retry this request using the same booking details',
      503,
    );
  } finally {
    await session.endSession();
  }
}
