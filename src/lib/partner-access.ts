/** Preparation stays open; commercial actions require an approved partner. */
export const canOperatePartner = (validated: boolean | null | undefined): boolean => validated === true;