export interface BlogPost {
  _id: string;
  title: string;
  slug: {
    current: string;
  } | null;
  mainImage?: {
    asset: {
      _ref: string;
      _type: "reference";
    };
    alt?: string;
  };
  body?: any[]; // Portable Text
  publishedAt?: string;
  _createdAt: string;
}

export interface PostListItem {
  _id: string;
  title: string;
  slug: {
    current: string;
  } | null;
  mainImage?: {
    asset: {
      _ref: string;
      _type: "reference";
    };
    alt?: string;
  };
  body?: any[]; // Portable Text - for accurate reading time calculation
  publishedAt?: string;
  _createdAt: string;
}
