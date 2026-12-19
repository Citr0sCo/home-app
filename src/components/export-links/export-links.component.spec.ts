import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LinkService } from '../../services/link-service/link.service';
import { IColumn } from '../../services/link-service/types/column.type';
import { ILink } from '../../services/link-service/types/link.type';
import { ExportLinksComponent } from './export-links.component';

function createLink(name: string, containerName: string | null): ILink {
    return {
        identifier: `id-${name}`,
        containerName,
        name,
        url: `https://${name}.example.com`,
        host: `${name}.example.com`,
        port: 443,
        iconUrl: '',
        sortOrder: 0,
        columnId: 'column-id',
        folderId: null
    };
}

describe('ExportLinksComponent', () => {
    let fixture: ComponentFixture<ExportLinksComponent>;
    let downloads: Array<string>;

    const columns: Array<IColumn> = [{
        identifier: 'column-id',
        name: 'Services',
        icon: 'server',
        sortOrder: 0,
        links: [
            createLink('Qbittorrent', 'qbittorrent@docker-local'),
            createLink('Immich', 'stack:immich'),
            createLink('Router', '__none__'),
            createLink('Plex', null)
        ],
        folders: [{
            identifier: 'folder-id',
            name: 'Media',
            icon: 'folder',
            sortOrder: 1,
            columnId: 'column-id',
            links: [createLink('Radarr', 'radarr@docker-nas')]
        }]
    }];

    beforeEach(async () => {
        downloads = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement): void {
            downloads.push(this.getAttribute('href')!);
        });

        await TestBed.configureTestingModule({
            declarations: [ExportLinksComponent],
            providers: [{ provide: LinkService, useValue: { getAllColumns: () => of(columns) } }]
        }).compileComponents();

        fixture = TestBed.createComponent(ExportLinksComponent);
        fixture.detectChanges();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        fixture.destroy();
        TestBed.resetTestingModule();
    });

    function exportedFile(): any {
        fixture.nativeElement.querySelector('.import-links').click();
        return JSON.parse(decodeURIComponent(downloads[0].replace('data:text/plain;charset=utf-8,', '')));
    }

    // Each link's docker container is picked by hand, so an export that drops
    // the choices quietly rebuilds the dashboard matching containers by name.
    it('writes each link\'s container choice into the exported file', () => {
        const file = exportedFile();

        expect(file[0].links.map((link: any) => link.containerName))
            .toEqual(['qbittorrent@docker-local', 'stack:immich', '__none__', null]);
        expect(file[0].folders[0].links[0].containerName).toBe('radarr@docker-nas');
    });
});
