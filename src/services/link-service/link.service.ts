import { Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { ILink } from './types/link.type';
import { finalize, Observable, of, tap } from 'rxjs';
import { LinkRepository } from './link.repository';
import { IColumn } from './types/column.type';
import { IFolder } from './types/folder.type';

const COLUMNS_CACHE_KEY = 'cachedColumns';
const LINKS_CACHE_KEY = 'cachedLinks';
const ONE_WEEK_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;
const ONE_MONTH_IN_MILLISECONDS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class LinkService {

    public readonly isLoadingLastAccess: WritableSignal<boolean> = signal(true);

    private _linkRepository: LinkRepository;
    private readonly _recentlyAccessedLinks = new Set<string>();
    private _trackedColumns: Signal<Array<IColumn>> | null = null;

    constructor(linkRepository: LinkRepository) {
        this._linkRepository = linkRepository;
    }

    /** Lets link cards see the other links on the dashboard. */
    public trackColumns(columns: Signal<Array<IColumn>>): void {
        this._trackedColumns = columns;
    }

    /**
     * Every link on the dashboard, loose in a column or inside a folder. Edits
     * update link objects in place, so this always reflects them.
     */
    public allTrackedLinks(): Array<ILink> {
        return (this._trackedColumns?.() ?? []).flatMap((column) => [
            ...(column.links ?? []),
            ...(column.folders ?? []).flatMap((folder) => folder.links ?? [])
        ]);
    }

    /** The dashboard's live columns, empty while no dashboard is on screen. */
    public trackedColumns(): Array<IColumn> {
        return this._trackedColumns?.() ?? [];
    }

    public getUpdatedLinks(): Observable<Array<ILink>> {
        return this._linkRepository.getAllLinks()
            .pipe(tap((links) => this.cacheLinks(links)));
    }

    public getUpdatedColumns(): Observable<Array<IColumn>> {
        return this.trackLastAccessLoading(this._linkRepository.getAllColumns()
            .pipe(tap((columns) => this.cacheColumns(columns))));
    }

    public getBackendColumns(): Observable<Array<IColumn>> {
        return this.trackLastAccessLoading(this._linkRepository.getAllColumns());
    }

    public linksDiffer(local: Array<IColumn>, remote: Array<IColumn>): boolean {
        return JSON.stringify(this.normalizeConfiguration(local)) !==
            JSON.stringify(this.normalizeConfiguration(remote));
    }

    public mergeLastAccessedAt(local: Array<IColumn>, remote: Array<IColumn>): Array<IColumn> {
        const remoteLinks = new Map<string, string | null>();

        for (const column of remote) {
            for (const link of [...column.links, ...column.folders.flatMap((folder) => folder.links)]) {
                if (link.identifier) {
                    remoteLinks.set(link.identifier.toLowerCase(), link.lastClickedAt ?? null);
                }
            }
        }

        const mergeLinks = (links: Array<ILink>): Array<ILink> => links.map((link) => {
            const identifier = link.identifier?.toLowerCase();
            let lastClickedAt: string | null = null;

            if (identifier && this._recentlyAccessedLinks.has(identifier)) {
                lastClickedAt = link.lastClickedAt ?? null;
            } else if (identifier) {
                lastClickedAt = remoteLinks.get(identifier) ?? null;
            }

            return { ...link, lastClickedAt };
        });

        return local.map((column) => ({
            ...column,
            links: mergeLinks(column.links),
            folders: column.folders.map((folder) => ({ ...folder, links: mergeLinks(folder.links) }))
        }));
    }

    public getAllColumns(): Observable<Array<IColumn>> {
        const columns = this.readCache<Array<IColumn>>(COLUMNS_CACHE_KEY, []);
        return of(columns.map((column) => ({
            ...column,
            links: column.links ?? [],
            folders: (column.folders ?? []).map((folder) => ({
                ...folder,
                links: folder.links ?? []
            }))
        })));
    }

    public getAllLinks(): Observable<Array<ILink>> {
        return of(this.readCache<Array<ILink>>(LINKS_CACHE_KEY, []));
    }

    public cacheColumns(columns: Array<IColumn>): void {
        localStorage.setItem(COLUMNS_CACHE_KEY, JSON.stringify(columns));
    }

    public addLink(link: ILink): Observable<ILink> {
        return this._linkRepository.addLink(link);
    }

    public importColumns(columns: Array<IColumn>): Observable<Array<IColumn>> {
        return this._linkRepository.importColumns(columns)
            .pipe(tap((updatedColumns) => this.cacheColumns(updatedColumns)));
    }

    public importLinks(links: Array<ILink>): Observable<Array<ILink>> {
        return this._linkRepository.importLinks(links)
            .pipe(tap((updatedLinks) => this.cacheLinks(updatedLinks)));
    }

    public updateLink(link: ILink): Observable<ILink> {
        return this._linkRepository.updateLink(link);
    }

    public deleteLink(identifier: string): Observable<any> {
        return this._linkRepository.deleteLink(identifier);
    }

    public recordLinkClick(identifier: string): void {
        this._linkRepository.recordLinkClick(identifier);
    }

    public recordLinkClickLocally(link: ILink): void {
        const lastClickedAt = new Date().toISOString();
        link.lastClickedAt = lastClickedAt;
        if (link.identifier) {
            this._recentlyAccessedLinks.add(link.identifier.toLowerCase());
        }

        const columns = this.readCache<Array<IColumn>>(COLUMNS_CACHE_KEY, []);
        let linkFound = false;

        for (const column of columns) {
            const columnLink = column.links?.find((item) => item.identifier === link.identifier);
            if (columnLink) {
                columnLink.lastClickedAt = lastClickedAt;
                linkFound = true;
            }

            for (const folder of column.folders ?? []) {
                const folderLink = folder.links?.find((item) => item.identifier === link.identifier);
                if (folderLink) {
                    folderLink.lastClickedAt = lastClickedAt;
                    linkFound = true;
                }
            }
        }

        if (linkFound) {
            this.cacheColumns(columns);
        }
    }

    public uploadLogo(identifier: string, data: FormData): Observable<string> {
        return this._linkRepository.uploadLogo(identifier, data);
    }

    public createColumn(column: IColumn): Observable<IColumn> {
        return this._linkRepository.createColumn(column);
    }

    public updateColumn(column: IColumn): Observable<IColumn> {
        return this._linkRepository.updateColumn(column);
    }

    public deleteColumn(identifier: string): Observable<void> {
        return this._linkRepository.deleteColumn(identifier);
    }

    public createFolder(folder: IFolder): Observable<IFolder> {
        return this._linkRepository.createFolder(folder);
    }

    public updateFolder(folder: IFolder): Observable<void> {
        return this._linkRepository.updateFolder(folder);
    }

    public deleteFolder(identifier: string): Observable<void> {
        return this._linkRepository.deleteFolder(identifier);
    }

    public refreshCache(): Observable<void> {
        return this._linkRepository.refreshCache();
    }

    public getLastClickedStatus(lastClickedAt: string | null | undefined): 'never' | 'recent' | 'week' | 'month' {
        if (!lastClickedAt) {
            return 'never';
        }

        const timestamp = this.parseTimestamp(lastClickedAt);
        if (timestamp === null) {
            return 'never';
        }

        const elapsed = Math.max(0, Date.now() - timestamp);
        if (elapsed >= ONE_MONTH_IN_MILLISECONDS) {
            return 'month';
        }

        if (elapsed >= ONE_WEEK_IN_MILLISECONDS) {
            return 'week';
        }

        return 'recent';
    }

    private normalizeConfiguration(value: any): any {
        if (Array.isArray(value)) {
            return value.map((item) => this.normalizeConfiguration(item));
        }

        if (value === null || typeof value !== 'object') {
            return value;
        }

        const entries = Object.entries(value);
        const url = entries.find(([key]) => key.toLowerCase() === 'url')?.[1];
        if (url !== undefined && !entries.some(([key]) => key.toLowerCase() === 'issecure')) {
            entries.push(['isSecure', typeof url === 'string' && url.toLowerCase().startsWith('https://')]);
        }

        return Object.fromEntries(entries
            .filter(([key, item]) => item !== null && item !== undefined &&
                !['health', 'lastclickedat', 'lastaccessedat'].includes(key.toLowerCase()))
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([key, item]) => [key, this.normalizeConfiguration(item)]));
    }

    private parseTimestamp(value: string): number | null {
        const normalizedValue = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
            ? value
            : `${value}Z`;
        const timestamp = Date.parse(normalizedValue);

        return Number.isNaN(timestamp) ? null : timestamp;
    }

    private trackLastAccessLoading<T>(request: Observable<T>): Observable<T> {
        this.isLoadingLastAccess.set(true);
        return request.pipe(finalize(() => this.isLoadingLastAccess.set(false)));
    }

    private cacheLinks(links: Array<ILink>): void {
        localStorage.setItem(LINKS_CACHE_KEY, JSON.stringify(links));
    }

    private readCache<T>(key: string, fallback: T): T {
        const cachedValue = localStorage.getItem(key);

        if (cachedValue === null) {
            return fallback;
        }

        try {
            return JSON.parse(cachedValue) as T;
        } catch {
            localStorage.removeItem(key);
            return fallback;
        }
    }

}
