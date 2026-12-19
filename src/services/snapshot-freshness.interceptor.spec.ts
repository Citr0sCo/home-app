import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DataFreshness } from '../core/data-freshness';
import { RECORDED_AT_HEADER, SNAPSHOT_KEY_HEADER, snapshotFreshnessInterceptor } from './snapshot-freshness.interceptor';

describe('snapshotFreshnessInterceptor', () => {
    let http: HttpClient;
    let controller: HttpTestingController;

    beforeEach(() => {
        DataFreshness.reset();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([snapshotFreshnessInterceptor])),
                provideHttpClientTesting()
            ]
        });
        http = TestBed.inject(HttpClient);
        controller = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        controller.verify();
        TestBed.resetTestingModule();
    });

    it('records when a snapshot response was fetched by the backend', () => {
        http.get('/api/sonarr/activity').subscribe();

        controller.expectOne('/api/sonarr/activity').flush({}, {
            headers: {
                [SNAPSHOT_KEY_HEADER]: 'SonarrActivity',
                [RECORDED_AT_HEADER]: '2026-12-06T12:00:00.0000000Z'
            }
        });

        expect(DataFreshness.recordedAt('SonarrActivity')()).toEqual(new Date('2026-12-06T12:00:00Z'));
    });

    it('ignores responses without snapshot headers', () => {
        http.get('/api/links').subscribe();

        controller.expectOne('/api/links').flush({});

        expect(DataFreshness.recordedAt('SonarrActivity')()).toBeNull();
    });
});
