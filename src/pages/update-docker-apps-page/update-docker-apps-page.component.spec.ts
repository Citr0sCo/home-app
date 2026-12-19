import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { BuildService } from '../../services/build-service/build.service';
import { StatService } from '../../services/stats-service/stat.service';
import {
    IDockerAppUpdateProgressResponse
} from '../../services/stats-service/types/docker-app-update-progress-response.response';
import { UpdateDockerAppsPageComponent } from './update-docker-apps-page.component';

describe('UpdateDockerAppsPageComponent', () => {
    let fixture: ComponentFixture<UpdateDockerAppsPageComponent>;
    let progress: Subject<IDockerAppUpdateProgressResponse | null>;

    beforeEach(async () => {
        progress = new Subject<IDockerAppUpdateProgressResponse | null>();

        await TestBed.configureTestingModule({
            declarations: [UpdateDockerAppsPageComponent],
            imports: [CommonModule],
            schemas: [NO_ERRORS_SCHEMA],
            providers: [
                { provide: StatService, useValue: { dockerAppUpdateProgress: progress, ngOnInit: () => undefined, ngOnDestroy: () => undefined } },
                { provide: BuildService, useValue: { updateAllDockerApps: () => of(null) } }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(UpdateDockerAppsPageComponent);
        fixture.detectChanges();
    });

    afterEach(() => {
        fixture.destroy();
        TestBed.resetTestingModule();
    });

    function logWindow(): HTMLElement | null {
        return fixture.nativeElement.querySelector('.log-window');
    }

    it('redraws the log as progress arrives over the websocket', () => {
        progress.next({ finished: false, result: 'Pulling sonarr' });
        fixture.detectChanges();

        expect(logWindow()?.textContent).toContain('Pulling sonarr');
        expect(fixture.nativeElement.querySelector('.fa-spinner')).not.toBeNull();

        progress.next({ finished: true, result: 'Pulling sonarr\nDone' });
        fixture.detectChanges();

        expect(logWindow()?.textContent).toContain('Done');
        expect(fixture.nativeElement.querySelector('.fa-spinner')).toBeNull();
        expect(fixture.nativeElement.querySelector('.fa-check')).not.toBeNull();
    });

    it('collapses the log when the header is clicked', () => {
        progress.next({ finished: true, result: 'Done' });
        fixture.detectChanges();

        fixture.nativeElement.querySelector('.header').click();
        fixture.detectChanges();

        expect(logWindow()).toBeNull();
    });
});
