import { type FavoritePrompt, favoritesStorage } from "@onpiste/storage";
import { useCallback, useEffect, useState } from "react";

interface UseFavoritePromptsReturn {
  favoritePrompts: FavoritePrompt[];
  handleBookmarkUpdateTitle: (id: number, title: string) => Promise<void>;
  handleBookmarkDelete: (id: number) => Promise<void>;
  handleBookmarkReorder: (draggedId: number, targetId: number) => Promise<void>;
  refreshFavorites: () => Promise<void>;
}

export const useFavoritePrompts = (): UseFavoritePromptsReturn => {
  const [favoritePrompts, setFavoritePrompts] = useState<FavoritePrompt[]>([]);

  const refreshFavorites = useCallback(async () => {
    try {
      const prompts = await favoritesStorage.getAllPrompts();
      setFavoritePrompts(prompts);
    } catch (error) {
      console.error("Failed to load favorite prompts:", error);
    }
  }, []);

  const handleBookmarkUpdateTitle = useCallback(
    async (id: number, title: string) => {
      try {
        await favoritesStorage.updatePromptTitle(id, title);
        await refreshFavorites();
      } catch (error) {
        console.error("Failed to update favorite prompt title:", error);
      }
    },
    [refreshFavorites],
  );

  const handleBookmarkDelete = useCallback(
    async (id: number) => {
      try {
        await favoritesStorage.removePrompt(id);
        await refreshFavorites();
      } catch (error) {
        console.error("Failed to delete favorite prompt:", error);
      }
    },
    [refreshFavorites],
  );

  const handleBookmarkReorder = useCallback(
    async (draggedId: number, targetId: number) => {
      try {
        // Directly pass IDs to storage function - it now handles the reordering logic
        await favoritesStorage.reorderPrompts(draggedId, targetId);

        // Fetch the updated list from storage to get the new IDs and reflect the authoritative order
        await refreshFavorites();
      } catch (error) {
        console.error("Failed to reorder favorite prompts:", error);
      }
    },
    [refreshFavorites],
  );

  // Load favorite prompts from storage on mount
  useEffect(() => {
    refreshFavorites();
  }, [refreshFavorites]);

  return {
    favoritePrompts,
    handleBookmarkUpdateTitle,
    handleBookmarkDelete,
    handleBookmarkReorder,
    refreshFavorites,
  };
};
