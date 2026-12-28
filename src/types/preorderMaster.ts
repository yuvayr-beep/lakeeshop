export interface PreorderShortageReason {
  id: number;
  reasonCode: string;
  reasonName: string;
  description: string;
  status: boolean;
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ClientPreorderPolicy {
  clientId: number;
  clientCode?: string;
  clientName?: string;
  allowPreorder: boolean;
  allowAdhoc?: boolean;
  allowPartial?: boolean;
  autoProcess?: boolean;
  active?: boolean;
  updatedAt?: string;
}

export interface UpdateClientPreorderPolicyDto {
  allowPreorder: boolean;
}
