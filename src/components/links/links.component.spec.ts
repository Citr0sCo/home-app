import { Subject } from 'rxjs';
import { LinkService } from '../../services/link-service/link.service';
import { StatService } from '../../services/stats-service/stat.service';
import { IColumn } from '../../services/link-service/types/column.type';
import { LinksComponent } from './links.component';

describe('LinksComponent', () => {
    const column = (name: string): IColumn => ({
        identifier: `${name}-id`,
        name,
        icon: 'fa fa-film',
        sortOrder: 0,
        links: [],
        folders: []
    } as unknown as IColumn);

    let backendColumns: Subject<Array<IColumn>>;
    let linkService: {
        getBackendColumns: ReturnType<typeof vi.fn>;
        mergeLastAccessedAt: ReturnType<typeof vi.fn>;
        cacheColumns: ReturnType<typeof vi.fn>;
        linksDiffer: ReturnType<typeof vi.fn>;
    };
    let component: LinksComponent;

    beforeEach(() => {
        backendColumns = new Subject<Array<IColumn>>();
        linkService = {
            getBackendColumns: vi.fn(() => backendColumns.asObservable()),
            mergeLastAccessedAt: vi.fn((local: Array<IColumn>) => local),
            cacheColumns: vi.fn(),
            linksDiffer: vi.fn(() => false)
        };
        component = new LinksComponent(linkService as unknown as LinkService, {} as StatService);
    });

    it('refetches links when the page is restored from the back/forward cache', () => {
        component.columns.set([column('Media')]);

        component.handlePageShow({ persisted: true } as PageTransitionEvent);
        backendColumns.next([column('Media')]);

        expect(linkService.getBackendColumns).toHaveBeenCalledOnce();
        expect(linkService.cacheColumns).toHaveBeenCalledOnce();
        expect(component.columns()).toEqual([column('Media')]);
    });

    it('does not refetch on a normal page show', () => {
        component.handlePageShow({ persisted: false } as PageTransitionEvent);

        expect(linkService.getBackendColumns).not.toHaveBeenCalled();
    });

    it('does not overwrite links being edited', () => {
        component.isEditModeEnabled.set(true);

        component.handlePageShow({ persisted: true } as PageTransitionEvent);

        expect(linkService.getBackendColumns).not.toHaveBeenCalled();
    });

    it('shows the backend links when nothing is cached locally', () => {
        component.handlePageShow({ persisted: true } as PageTransitionEvent);
        backendColumns.next([column('Media'), column('System')]);

        expect(component.columns().map((item) => item.name)).toEqual(['Media', 'System']);
        expect(linkService.cacheColumns).toHaveBeenCalledWith([column('Media'), column('System')]);
        expect(linkService.mergeLastAccessedAt).not.toHaveBeenCalled();
        expect(component.hasDifferentLinks()).toBe(false);
    });
});
