import { ILink } from './types/link.type';

export class LinkMapper {

    public static map(response: any): Array<ILink> {
        return response.map((link: any) => LinkMapper.mapSingle(link));
    }

    public static mapSingle(link: any): ILink {
        return {
            identifier: link.Identifier,
            containerName: link.ContainerName ?? null,
            name: link.Name,
            url: link.Url,
            host: link.Host,
            port: link.Port,
            isSecure: link.IsSecure,
            iconUrl: link.IconUrl,
            sortOrder: link.SortOrder,
            columnId: link.ColumnId,
            folderId: link.FolderId ?? null,
            category: link.Category
        };
    }

    public static mapToApi(links: Array<ILink>): any {
        return links.map((link: any) => LinkMapper.mapToApiSingle(link));
    }

    public static mapToApiSingle(link: ILink): any {
        return {
            Identifier: link.identifier,
            ContainerName: link.containerName,
            Name: link.name,
            Url: link.url,
            Host: link.host,
            Port: link.port,
            IsSecure: link.isSecure ?? LinkMapper.isSecureUrl(link.url),
            IconUrl: link.iconUrl,
            SortOrder: link.sortOrder,
            ColumnId: link.columnId,
            FolderId: link.folderId,
            Category: link.category
        };
    }

    // A link's url is nullable on the API, and an import file can hold one
    // saved without it, so infer the flag without reading into nothing.
    private static isSecureUrl(url: string | null | undefined): boolean {
        return (url ?? '').toLowerCase().startsWith('https://');
    }
}
