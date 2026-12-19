export interface ISetting {
    key: string;
    label: string;
    description: string;
    value: string;
    isSecret: boolean;
    isConfigured: boolean;
}
