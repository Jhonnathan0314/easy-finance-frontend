import { confirmGuarded } from './guarded-action';

describe('confirmGuarded', () => {
  it('reserves the key before the dialog opens and keeps it after a confirmation', async () => {
    const inFlight = new Set<string>();
    let accept!: (value: boolean) => void;
    const pending = confirmGuarded(inFlight, 'k', () => new Promise<boolean>((resolve) => (accept = resolve)));

    expect(inFlight.has('k')).toBeTrue();
    accept(true);

    expect(await pending).toBeTrue();
    expect(inFlight.has('k')).toBeTrue();
  });

  it('refuses a second call with the same key without opening another dialog', async () => {
    const inFlight = new Set<string>();
    const ask = jasmine.createSpy('ask').and.returnValue(new Promise<boolean>(() => undefined));

    void confirmGuarded(inFlight, 'k', ask);
    const second = await confirmGuarded(inFlight, 'k', ask);

    expect(second).toBeFalse();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('releases the key when the dialog is dismissed, the context is no longer valid, or asking fails', async () => {
    const inFlight = new Set<string>();

    expect(await confirmGuarded(inFlight, 'a', async () => false)).toBeFalse();
    expect(inFlight.has('a')).toBeFalse();

    expect(await confirmGuarded(inFlight, 'b', async () => true, () => false)).toBeFalse();
    expect(inFlight.has('b')).toBeFalse();

    await expectAsync(confirmGuarded(inFlight, 'c', () => Promise.reject(new Error('x')))).toBeRejected();
    expect(inFlight.has('c')).toBeFalse();
  });

  it('does not release a reservation that belongs to the operation already running', async () => {
    const inFlight = new Set<string>(['k']);

    expect(await confirmGuarded(inFlight, 'k', async () => true)).toBeFalse();
    expect(inFlight.has('k')).toBeTrue();
  });
});
