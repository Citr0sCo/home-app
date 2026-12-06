import { CommonModule } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { LinkRepository } from '../../services/link-service/link.repository';
import { LinkService } from '../../services/link-service/link.service';
import { PendingRequestCancellationService } from '../../services/pending-request-cancellation.service';
import { IColumn } from '../../services/link-service/types/column.type';
import { ILink } from '../../services/link-service/types/link.type';
import { HeaderComponent } from './header.component';

interface IVisualViewportStub {
    height: number;
    offsetTop: number;
    listenerCount(): number;
    dispatch(eventType: string): void;
}

// jsdom does not implement window.visualViewport, which the component uses to
// stay inside the area left visible by the on-screen keyboard.
function stubVisualViewport(height: number, offsetTop: number): IVisualViewportStub {
    const listeners: Map<string, Set<EventListener>> = new Map();

    const viewport = {
        height,
        offsetTop,
        addEventListener(type: string, listener: EventListener): void {
            const typeListeners: Set<EventListener> = listeners.get(type) ?? new Set();
            typeListeners.add(listener);
            listeners.set(type, typeListeners);
        },
        removeEventListener(type: string, listener: EventListener): void {
            listeners.get(type)?.delete(listener);
        },
        listenerCount(): number {
            return Array.from(listeners.values()).reduce((count, typeListeners) => count + typeListeners.size, 0);
        },
        dispatch(eventType: string): void {
            listeners.get(eventType)?.forEach((listener) => listener(new Event(eventType)));
        }
    };

    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });

    return viewport;
}

function createLink(name: string, url: string | null): ILink {
    return {
        identifier: `id-${name}`,
        containerName: null,
        name,
        url: url as unknown as string,
        host: name.toLowerCase(),
        port: 443,
        iconUrl: '',
        sortOrder: 0,
        columnId: 'column-1',
        folderId: null
    };
}

function createColumn(links: Array<ILink>): IColumn {
    return { identifier: 'column-1', name: 'Services', icon: 'fa-server', sortOrder: 0, links, folders: [] };
}

describe('HeaderComponent', () => {
    let fixture: ComponentFixture<HeaderComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            declarations: [HeaderComponent],
            imports: [CommonModule, FormsModule],
            providers: [
                LinkService,
                LinkRepository,
                PendingRequestCancellationService,
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(HeaderComponent);
        fixture.detectChanges();
    });

    afterEach(() => {
        fixture.destroy();
        TestBed.resetTestingModule();
        Reflect.deleteProperty(window, 'visualViewport');
    });

    function searchBar(): HTMLElement {
        return fixture.nativeElement.querySelector('.header-component__search');
    }

    function dialogInput(): HTMLInputElement | null {
        return fixture.nativeElement.querySelector('.search-dialog input');
    }

    function resultNames(): Array<string> {
        return Array.from(fixture.nativeElement.querySelectorAll('.search-result:not(.search-result--google) .search-result__name'))
            .map((element) => (element as HTMLElement).textContent!.trim());
    }

    function search(query: string): void {
        searchBar().click();
        fixture.detectChanges();

        const input: HTMLInputElement = dialogInput()!;
        input.value = query;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    it('searches the links the dashboard loaded after the header was created', () => {
        TestBed.inject(LinkService).trackColumns(signal([createColumn([
            createLink('Grafana', 'https://grafana.example.com'),
            createLink('Plex', 'https://plex.example.com')
        ])]));

        search('graf');

        expect(resultNames()).toEqual(['Grafana']);
    });

    it('narrows the results when a link was saved without a url', () => {
        TestBed.inject(LinkService).trackColumns(signal([createColumn([
            createLink('Nextcloud', null),
            createLink('Plex', 'https://plex.example.com')
        ])]));

        search('plex');

        expect(resultNames()).toEqual(['Plex']);
    });

    it('repaints the clock every second', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 11, 6, 9, 30, 0));
        const clockFixture: ComponentFixture<HeaderComponent> = TestBed.createComponent(HeaderComponent);
        clockFixture.detectChanges();
        const text = (): string => clockFixture.nativeElement.textContent;

        expect(text()).toContain('09:30:00');

        vi.advanceTimersByTime(2000);
        clockFixture.detectChanges();

        expect(text()).toContain('09:30:02');

        clockFixture.destroy();
        vi.useRealTimers();
    });

    it('opens the search and focuses its input when the floating bar is tapped', () => {
        expect(dialogInput()).toBeNull();

        searchBar().click();
        fixture.detectChanges();

        expect(dialogInput()).not.toBeNull();
        expect(document.activeElement).toBe(dialogInput());
    });

    it('opens the search and focuses its input when the search icon is tapped', () => {
        const icon: HTMLElement = fixture.nativeElement.querySelector('.header-component__search .c-icon');

        icon.click();
        fixture.detectChanges();

        expect(dialogInput()).not.toBeNull();
        expect(document.activeElement).toBe(dialogInput());
    });

    it('focuses the input synchronously while the tap is handled', () => {
        searchBar().click();

        expect(document.activeElement).toBe(dialogInput());
    });

    it('keeps the search overlay inside the visual viewport left by the keyboard', () => {
        const viewport: IVisualViewportStub = stubVisualViewport(800, 0);

        searchBar().click();
        fixture.detectChanges();

        const overlay: HTMLElement = fixture.nativeElement.querySelector('.search-overlay');
        expect(overlay.style.getPropertyValue('--search-overlay-height')).toBe('800px');
        expect(overlay.style.getPropertyValue('--search-overlay-top')).toBe('0px');

        viewport.height = 420;
        viewport.offsetTop = 96;
        viewport.dispatch('resize');

        expect(overlay.style.getPropertyValue('--search-overlay-height')).toBe('420px');
        expect(overlay.style.getPropertyValue('--search-overlay-top')).toBe('96px');
    });

    it('stops tracking the visual viewport once the search is closed', () => {
        const viewport: IVisualViewportStub = stubVisualViewport(800, 0);

        searchBar().click();
        fixture.detectChanges();
        expect(viewport.listenerCount()).toBe(2);

        fixture.nativeElement.querySelector('.search-overlay').click();
        fixture.detectChanges();

        expect(dialogInput()).toBeNull();
        expect(viewport.listenerCount()).toBe(0);
    });
});
