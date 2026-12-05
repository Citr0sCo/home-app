import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PendingRequestCancellationService } from '../services/pending-request-cancellation.service';
import { AppComponent } from './app.component';

@Component({ selector: 'empty-page', template: '', standalone: true })
class EmptyPageComponent {
}

describe('AppComponent', () => {
    beforeEach(async () => {
        await TestBed.configureTestingModule({
            declarations: [AppComponent],
            providers: [
                provideRouter([
                    { path: 'home', component: EmptyPageComponent },
                    { path: 'settings', component: EmptyPageComponent }
                ])
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA]
        }).compileComponents();
    });

    it('should create the app', () => {
        const fixture = TestBed.createComponent(AppComponent);
        const app = fixture.componentInstance;
        expect(app).toBeTruthy();
    });

    it('should have as title \'home-box-landing\'', () => {
        const fixture = TestBed.createComponent(AppComponent);
        const app = fixture.componentInstance;
        expect(app.title).toEqual('home-box-landing');
    });

    it('cancels pending requests when a destination anchor is clicked', () => {
        const fixture = TestBed.createComponent(AppComponent);
        const app = fixture.componentInstance;
        const cancellationService = TestBed.inject(PendingRequestCancellationService);
        const cancelAll = vi.spyOn(cancellationService, 'cancelAll');
        const anchor = document.createElement('a');
        const child = document.createElement('span');
        anchor.href = '/home';
        anchor.appendChild(child);

        app.handleDocumentClick({ target: child, defaultPrevented: false } as unknown as MouseEvent);

        expect(cancelAll).toHaveBeenCalledOnce();
    });

    // A RouterLink click has already activated the next page (and started its
    // requests) by the time it bubbles to the document, so cancelling there
    // would kill the new page's requests — e.g. the settings page never loading.
    it('does not cancel requests for clicks the router already handled', () => {
        const fixture = TestBed.createComponent(AppComponent);
        const cancelAll = vi.spyOn(TestBed.inject(PendingRequestCancellationService), 'cancelAll');
        const anchor = document.createElement('a');
        anchor.href = '/settings';

        fixture.componentInstance.handleDocumentClick({ target: anchor, defaultPrevented: true } as unknown as MouseEvent);

        expect(cancelAll).not.toHaveBeenCalled();
    });

    it('cancels pending requests when an in-app navigation starts', async () => {
        TestBed.createComponent(AppComponent);
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/home');
        const cancelAll = vi.spyOn(TestBed.inject(PendingRequestCancellationService), 'cancelAll');

        await router.navigateByUrl('/settings');

        expect(cancelAll).toHaveBeenCalledOnce();
    });

    it('does not cancel requests on the initial navigation', async () => {
        TestBed.createComponent(AppComponent);
        const cancelAll = vi.spyOn(TestBed.inject(PendingRequestCancellationService), 'cancelAll');

        await TestBed.inject(Router).navigateByUrl('/home');

        expect(cancelAll).not.toHaveBeenCalled();
    });
});
