// Simple in-memory store for the multi-step Post Work flow
type Draft = {
  category_id?: string;
  category_name?: string;
  description?: string;
  price?: number;
  negotiable?: boolean;
  contact_pref?: "call" | "bid";
  phone?: string;
  address?: {
    pincode?: string;
    house_no?: string;
    area?: string;
    landmark?: string;
    city?: string;
    state?: string;
  };
  lat?: number;
  lng?: number;
};

let draft: Draft = {};

export const postDraft = {
  get: () => draft,
  set: (patch: Partial<Draft>) => {
    draft = { ...draft, ...patch };
  },
  reset: () => {
    draft = {};
  },
};
