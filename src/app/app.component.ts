import { Component, DestroyRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { PendingRequestCancellationService } from '../services/pending-request-cancellation.service';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    standalone: false
})
export class AppComponent {
    public title = 'home-box-landing';

    private readonly _pendingRequestCancellationService: PendingRequestCancellationService;

    constructor(pendingRequestCancellationService: PendingRequestCancellationService) {
        this._pendingRequestCancellationService = pendingRequestCancellationService;

        // In-app navigations cancel the previous page's requests here, before
        // the next page is created, so its own requests are left alone.
        inject(Router).events
            .pipe(
                filter((event): event is NavigationStart => event instanceof NavigationStart && event.id > 1),
                takeUntilDestroyed(inject(DestroyRef))
            )
            .subscribe(() => this._pendingRequestCancellationService.cancelAll());
    }

    @HostListener('document:click', ['$event'])
    public handleDocumentClick(event: MouseEvent): void {
        // RouterLink prevents the default action and has already activated the
        // next page (which may have started its own requests) by the time the
        // click bubbles here; NavigationStart covers that case instead.
        if (event.defaultPrevented) {
            return;
        }

        const target = event.target;

        if (!(target instanceof Element)) {
            return;
        }

        const anchor = target.closest('a');

        if (anchor !== null && anchor.getAttribute('href') !== null) {
            this._pendingRequestCancellationService.cancelAll();
        }
    }
}
