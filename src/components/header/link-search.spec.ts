import { IColumn } from '../../services/link-service/types/column.type';
import { ILink } from '../../services/link-service/types/link.type';
import { findLinkSearchResults, flattenLinks } from './link-search';

function createLink(name: string, sortOrder = 0, folderId: string | null = null): ILink {
    return {
        identifier: name,
        containerName: null,
        name,
        url: `https://${name}.example.com`,
        host: name,
        port: 443,
        iconUrl: '',
        sortOrder,
        columnId: 'column-1',
        folderId
    };
}

describe('link search', () => {
    const columns: Array<IColumn> = [{
        identifier: 'column-1',
        name: 'Services',
        icon: 'fa-server',
        sortOrder: 0,
        links: [createLink('Plex'), createLink('Pihole', 1)],
        folders: [{
            identifier: 'folder-1',
            name: 'Media',
            icon: 'fa-folder',
            sortOrder: 2,
            columnId: 'column-1',
            links: [createLink('Radarr', 0, 'folder-1')]
        }]
    }];

    it('flattens direct and folder links with their location context', () => {
        expect(flattenLinks(columns).map((result) => [result.link!.name, result.folderName, result.columnName])).toEqual([
            ['Plex', null, 'Services'],
            ['Pihole', null, 'Services'],
            ['Radarr', 'Media', 'Services']
        ]);
    });

    it('returns every link for an empty query', () => {
        expect(findLinkSearchResults(columns, '').map((result) => result.link!.name)).toEqual(['Plex', 'Pihole', 'Radarr']);
    });

    it('ranks exact and partial name matches ahead of other matches', () => {
        expect(findLinkSearchResults(columns, 'pihole').map((result) => result.link!.name)).toEqual(['Pihole']);
        expect(findLinkSearchResults(columns, 'plex').map((result) => result.link!.name)).toEqual(['Plex']);
    });

    it('finds a close link when the query contains a spelling mistake', () => {
        expect(findLinkSearchResults(columns, 'pihol').map((result) => result.link!.name)).toEqual(['Pihole']);
    });

    it('returns no links when the query is not reasonably close', () => {
        expect(findLinkSearchResults(columns, 'calendar')).toEqual([]);
    });

    it('still searches the other links when one was saved without a url', () => {
        const linkWithoutUrl = { ...createLink('Nextcloud', 3), url: null as unknown as string };
        const columnsWithGaps: Array<IColumn> = [{ ...columns[0], links: [...columns[0].links, linkWithoutUrl] }];

        expect(findLinkSearchResults(columnsWithGaps, 'pihole').map((result) => result.link!.name)).toEqual(['Pihole']);
        expect(findLinkSearchResults(columnsWithGaps, 'nextcloud').map((result) => result.link!.name)).toEqual(['Nextcloud']);
    });

    it('leaves a link saved without a name out of the matches', () => {
        const linkWithoutName = { ...createLink('Plex', 3), identifier: 'no-name', name: null as unknown as string };
        const columnsWithGaps: Array<IColumn> = [{ ...columns[0], links: [...columns[0].links, linkWithoutName] }];

        expect(findLinkSearchResults(columnsWithGaps, 'pi').map((result) => result.link!.name)).toEqual(['Pihole']);
    });
});
