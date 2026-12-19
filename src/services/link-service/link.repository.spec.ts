import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { LinkRepository } from './link.repository';

describe('LinkRepository', () => {
    let repository: LinkRepository;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                LinkRepository,
                provideHttpClient(),
                provideHttpClientTesting()
            ]
        });

        repository = TestBed.inject(LinkRepository);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
        TestBed.resetTestingModule();
    });

    it('attaches persisted last-access timestamps to column and folder links', () => {
        const columnLinkId = 'a3e832d1-1507-4abc-aebc-9d9bf640f001';
        const folderLinkId = 'a3e832d1-1507-4abc-aebc-9d9bf640f002';
        const columnTimestamp = '2026-10-01T10:00:00Z';
        const folderTimestamp = '2026-10-02T11:00:00Z';
        let result: any;

        const subscription = repository.getAllColumns().subscribe((columns) => result = columns);

        http.expectOne(`${environment.apiBaseUrl}/api/columns`).flush({
            Columns: [{
                Identifier: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001',
                Name: 'Services',
                SortOrder: 0,
                Icon: 'server',
                Links: [createLink(columnLinkId)],
                Folders: [{
                    Identifier: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3002',
                    Name: 'Media',
                    Icon: 'folder',
                    SortOrder: 0,
                    ColumnId: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001',
                    Links: [createLink(folderLinkId)]
                }]
            }]
        });

        http.expectOne(`${environment.apiBaseUrl}/api/links/last-accessed`).flush({
            Links: [
                { Identifier: columnLinkId.toUpperCase(), LastAccessedAt: columnTimestamp },
                { Identifier: folderLinkId, LastAccessedAt: folderTimestamp }
            ]
        });

        expect(result[0].links[0].lastClickedAt).toBe(columnTimestamp);
        expect(result[0].folders[0].links[0].lastClickedAt).toBe(folderTimestamp);
        subscription.unsubscribe();
    });

    /**
     * The whole import/export journey: what the API returns, through the file
     * export writes, back into the request import sends. Each link's docker
     * container is picked by hand, so losing it anywhere means the dashboard
     * silently shows the wrong usage, or none.
     */
    it('carries every container choice from the API through an export file and back into the import request', () => {
        let exported: any;

        const subscription = repository.getAllColumns().subscribe((columns) => exported = columns);

        http.expectOne(`${environment.apiBaseUrl}/api/columns`).flush({
            Columns: [{
                Identifier: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001',
                Name: 'Services',
                SortOrder: 0,
                Icon: 'server',
                Links: [
                    { ...createLink('a3e832d1-1507-4abc-aebc-9d9bf640f001'), ContainerName: 'qbittorrent@docker-local' },
                    { ...createLink('a3e832d1-1507-4abc-aebc-9d9bf640f002'), ContainerName: 'stack:immich' },
                    { ...createLink('a3e832d1-1507-4abc-aebc-9d9bf640f003'), ContainerName: '__none__' },
                    { ...createLink('a3e832d1-1507-4abc-aebc-9d9bf640f004') }
                ],
                Folders: [{
                    Identifier: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3002',
                    Name: 'Media',
                    Icon: 'folder',
                    SortOrder: 0,
                    ColumnId: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001',
                    Links: [{ ...createLink('a3e832d1-1507-4abc-aebc-9d9bf640f005'), ContainerName: 'radarr@docker-nas' }]
                }]
            }]
        });

        http.expectOne(`${environment.apiBaseUrl}/api/links/last-accessed`).flush({ Links: [] });

        // What the export button writes to columns.json, read back in.
        const file = JSON.parse(JSON.stringify(exported));
        expect(file[0].links.map((link: any) => link.containerName))
            .toEqual(['qbittorrent@docker-local', 'stack:immich', '__none__', null]);
        expect(file[0].folders[0].links[0].containerName).toBe('radarr@docker-nas');

        const importSubscription = repository.importColumns(file).subscribe();
        const request = http.expectOne(`${environment.apiBaseUrl}/api/columns/import`);

        expect(request.request.body.Columns[0].Links.map((link: any) => link.ContainerName))
            .toEqual(['qbittorrent@docker-local', 'stack:immich', '__none__', null]);
        expect(request.request.body.Columns[0].Folders[0].Links[0].ContainerName).toBe('radarr@docker-nas');

        request.flush({ Columns: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/columns`).flush({ Columns: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/links/last-accessed`).flush({ Links: [] });
        subscription.unsubscribe();
        importSubscription.unsubscribe();
    });

    // A link's url is nullable, so an import file can hold one without it;
    // building the request used to throw and the whole import failed.
    it('imports a column holding a link that was saved without a url', () => {
        const file: any = [{
            identifier: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001',
            name: 'Services',
            sortOrder: 0,
            icon: 'server',
            links: [{
                identifier: null, containerName: 'nextcloud@docker-local', name: 'Nextcloud',
                url: null, host: 'nextcloud', port: 443, iconUrl: '', sortOrder: 0,
                columnId: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001', folderId: null
            }],
            folders: []
        }];

        const subscription = repository.importColumns(file).subscribe();
        const request = http.expectOne(`${environment.apiBaseUrl}/api/columns/import`);

        expect(request.request.body.Columns[0].Links[0].IsSecure).toBe(false);
        expect(request.request.body.Columns[0].Links[0].ContainerName).toBe('nextcloud@docker-local');

        request.flush({ Columns: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/columns`).flush({ Columns: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/links/last-accessed`).flush({ Links: [] });
        subscription.unsubscribe();
    });

    it('carries each container choice into a links-only import request', () => {
        const links: any = [
            { identifier: null, containerName: 'sonarr@docker-local', name: 'Sonarr', url: 'https://sonarr.example.com', host: 'sonarr.example.com', port: 443, iconUrl: '', sortOrder: 0, columnId: 'column-id', folderId: null },
            { identifier: null, containerName: '__none__', name: 'Router', url: 'https://192.168.1.1', host: '192.168.1.1', port: 443, iconUrl: '', sortOrder: 1, columnId: 'column-id', folderId: null }
        ];

        const subscription = repository.importLinks(links).subscribe();
        const request = http.expectOne(`${environment.apiBaseUrl}/api/links/import`);

        expect(request.request.body.Links.map((link: any) => link.ContainerName))
            .toEqual(['sonarr@docker-local', '__none__']);

        request.flush({ Links: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/links`).flush({ Links: [] });
        http.expectOne(`${environment.apiBaseUrl}/api/links/last-accessed`).flush({ Links: [] });
        subscription.unsubscribe();
    });

    function createLink(identifier: string): any {
        return {
            Identifier: identifier,
            Name: 'Dashboard',
            Url: 'https://example.com',
            Host: 'example.com',
            Port: 443,
            IsSecure: true,
            IconUrl: 'icon.png',
            SortOrder: 0,
            ColumnId: '9e1732b6-eef7-4a5b-8ceb-c9fc0c3b3001'
        };
    }
});
