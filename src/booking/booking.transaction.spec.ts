import type { Connection } from 'mongoose';
import { bookingTransaction } from './booking.transaction.js';

function setup() {
  const session = {
    startTransaction: vi.fn(),
    commitTransaction: vi.fn().mockResolvedValue(undefined),
    abortTransaction: vi.fn().mockResolvedValue(undefined),
    inTransaction: vi.fn().mockReturnValue(true),
    endSession: vi.fn().mockResolvedValue(undefined),
  };
  return {
    session,
    connection: {
      startSession: vi.fn().mockResolvedValue(session),
    } as unknown as Connection,
  };
}
function transactionError(label: string) {
  return Object.assign(new Error('Synthetic transaction error'), {
    hasErrorLabel: (value: string) => value === label,
  });
}

describe('booking transaction retry boundaries', () => {
  it('repeats the commit only when a commit result is uncertain', async () => {
    const { connection, session } = setup();
    session.commitTransaction.mockRejectedValueOnce(
      transactionError('UnknownTransactionCommitResult'),
    );
    const body = vi.fn().mockResolvedValue('result');
    await expect(bookingTransaction(connection, body)).resolves.toBe('result');
    expect(body).toHaveBeenCalledTimes(1);
    expect(session.commitTransaction).toHaveBeenCalledTimes(2);
    expect(session.endSession).toHaveBeenCalledOnce();
  });
  it('reruns the transaction body after an aborted transient failure', async () => {
    const { connection, session } = setup();
    const body = vi
      .fn()
      .mockRejectedValueOnce(transactionError('TransientTransactionError'))
      .mockResolvedValue('result');
    await expect(bookingTransaction(connection, body)).resolves.toBe('result');
    expect(session.abortTransaction).toHaveBeenCalledOnce();
    expect(body).toHaveBeenCalledTimes(2);
  });
  it('bounds transient retries and gives the caller a stable retry code', async () => {
    const { connection, session } = setup();
    const body = vi
      .fn()
      .mockRejectedValue(transactionError('TransientTransactionError'));
    await expect(bookingTransaction(connection, body)).rejects.toMatchObject({
      response: { bookingCode: 'BOOKING_RETRY' },
    });
    expect(body).toHaveBeenCalledTimes(5);
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});
