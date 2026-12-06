import { DataFreshness } from './data-freshness';

describe('DataFreshness', () => {

    beforeEach(() => DataFreshness.reset());

    it('keeps the newest time recorded for a key', () => {
        DataFreshness.record('key', new Date('2026-12-06T12:00:10Z'));
        DataFreshness.record('key', new Date('2026-12-06T12:00:00Z'));

        expect(DataFreshness.recordedAt('key')()).toEqual(new Date('2026-12-06T12:00:10Z'));
    });

    it('ignores invalid dates', () => {
        DataFreshness.record('key', new Date('not a date'));

        expect(DataFreshness.recordedAt('key')()).toBeNull();
    });

    it('treats data as stale only after the threshold', () => {
        const recordedAt = new Date('2026-12-06T12:00:00Z');

        expect(DataFreshness.isStale(null, recordedAt.getTime() + 600000)).toBe(false);
        expect(DataFreshness.isStale(recordedAt, recordedAt.getTime() + 180000)).toBe(false);
        expect(DataFreshness.isStale(recordedAt, recordedAt.getTime() + 180001)).toBe(true);
    });
});
