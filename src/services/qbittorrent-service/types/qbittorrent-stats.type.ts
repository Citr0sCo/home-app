export interface IQBitTorrentStats {
    identifier: string;
    totalTorrents: number;
    uploadRate: number;
    downloadRate: number;
    totalLeeches: number;
    downloadedLast30Days: number;
    uploadedLast30Days: number;
}
