import { Box, Stack, Typography } from "@mui/material";
import type { Collection } from "ente-media/collection";
import type { CollectionSummary } from "ente-new/photos/services/collection-summary";
import { t } from "i18next";
import { AlbumTile } from "./AlbumTile";

export const nestedAlbumsStripHeight = 228;

interface NestedAlbumsStripProps {
    albums: CollectionSummary[];
    collections?: Collection[];
    onSelectAlbum: (id: number) => void;
}

export const NestedAlbumsStrip = ({
    albums,
    collections,
    onSelectAlbum,
}: NestedAlbumsStripProps) => {
    const collectionByID = new Map(collections?.map((c) => [c.id, c]));
    if (!albums.length) return null;
    return (
        <Stack sx={{ gap: "12px", px: { xs: "14px", md: "24px" }, pb: "8px" }}>
            <Typography
                component="h2"
                sx={{
                    fontSize: 14,
                    lineHeight: "20px",
                    fontWeight: 600,
                    color: "text.muted",
                }}
            >
                {t("nested_albums")}
            </Typography>
            <Box
                sx={{
                    display: "flex",
                    gap: "16px",
                    overflowX: "auto",
                    pb: "4px",
                    "--album-tile-width": "140px",
                    "--album-name-size": "14px",
                    "--album-count-size": "12px",
                }}
            >
                {albums.map((album) => (
                    <Box key={album.id} sx={{ flex: "0 0 auto" }}>
                        <AlbumTile
                            album={album}
                            collection={collectionByID.get(album.id)}
                            onSelectAlbum={onSelectAlbum}
                        />
                    </Box>
                ))}
            </Box>
        </Stack>
    );
};
