import { TestBed } from '@angular/core/testing';
import { DataFreshness } from '../../core/data-freshness';
import { DataFreshnessComponent } from './data-freshness.component';

describe('DataFreshnessComponent', () => {

    beforeEach(() => {
        DataFreshness.reset();
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
        TestBed.resetTestingModule();
    });

    const createComponent = (key: string): DataFreshnessComponent => {
        TestBed.configureTestingModule({ declarations: [DataFreshnessComponent] });
        TestBed.overrideComponent(DataFreshnessComponent, { set: { template: '' } });
        const fixture = TestBed.createComponent(DataFreshnessComponent);
        fixture.componentRef.setInput('key', key);
        fixture.detectChanges();
        return fixture.componentInstance;
    };

    it('shows nothing until data has been recorded for its key', () => {
        const component = createComponent('SonarrActivity');

        expect(component.recordedAt()).toBeNull();
        expect(component.isStale()).toBe(false);
    });

    it('follows the recorded time for its key only', () => {
        const component = createComponent('SonarrActivity');

        DataFreshness.record('RadarrActivity', new Date('2026-12-06T11:59:50Z'));
        expect(component.recordedAt()).toBeNull();

        DataFreshness.record('SonarrActivity', new Date('2026-12-06T11:59:50Z'));
        expect(component.recordedAt()).toEqual(new Date('2026-12-06T11:59:50Z'));
        expect(component.isStale()).toBe(false);
    });

    it('marks data as stale once it has missed two polls', () => {
        const component = createComponent('SonarrActivity');
        DataFreshness.record('SonarrActivity', new Date('2026-12-06T11:59:50Z'));

        vi.advanceTimersByTime(2 * 60 * 1000);
        expect(component.isStale()).toBe(false);

        vi.advanceTimersByTime(60 * 1000);

        expect(component.isStale()).toBe(true);
    });
});
