import type { FavoritePrompt } from "@onpiste/storage";
import useDarkMode from "../hooks/useDarkMode";
import BookmarkList from "./BookmarkList";

type Props = {
  favoritePrompts: FavoritePrompt[];
  onBookmarkSelect: (bookmark: FavoritePrompt) => Promise<void>;
  onBookmarkUpdateTitle: (id: number, title: string) => Promise<void>;
  onBookmarkDelete: (id: number) => Promise<void>;
  onBookmarkReorder: (draggedId: number, targetId: number) => Promise<void>;
};

export default function BookmarkArea({
  favoritePrompts,
  onBookmarkSelect,
  onBookmarkUpdateTitle,
  onBookmarkDelete,
  onBookmarkReorder,
}: Props) {
  const isDarkMode = useDarkMode();

  return (
    <div className="flex-1 overflow-y-auto">
      <BookmarkList
        bookmarks={favoritePrompts}
        onBookmarkSelect={onBookmarkSelect}
        onBookmarkUpdateTitle={onBookmarkUpdateTitle}
        onBookmarkDelete={onBookmarkDelete}
        onBookmarkReorder={onBookmarkReorder}
        isDarkMode={isDarkMode}
      />
    </div>
  );
}
