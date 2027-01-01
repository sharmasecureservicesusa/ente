import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    List,
    ListItemButton,
    ListItemText,
} from "@mui/material";
import type { ModalVisibilityProps } from "ente-base/components/utils/modal";
import type { Collection } from "ente-media/collection";
import { NestedAlbumHierarchy } from "ente-media/nested-albums";
import { updateCollectionParent } from "ente-new/photos/services/collection";
import { t } from "i18next";
import { useMemo, useState, type FC } from "react";

interface MoveAlbumDialogProps extends ModalVisibilityProps {
    collection: Collection;
    collections: Collection[];
    userID: number;
    onRemotePull: () => Promise<void>;
}

export const MoveAlbumDialog: FC<MoveAlbumDialogProps> = ({
    open,
    onClose,
    collection,
    collections,
    userID,
    onRemotePull,
}) => {
    const [saving, setSaving] = useState(false);
    const nodes = useMemo(
        () => NestedAlbumHierarchy.nodesFromCollections(collections, userID),
        [collections, userID],
    );
    const currentParentID = NestedAlbumHierarchy.effectiveParentID(
        NestedAlbumHierarchy.nodeFromCollection(collection, userID),
        NestedAlbumHierarchy.nodesByID(nodes),
        userID,
    );
    const parents = NestedAlbumHierarchy.eligibleParents(
        collection.id,
        nodes,
        userID,
    );
    const collectionByID = new Map(collections.map((item) => [item.id, item]));

    const moveTo = async (parentCollectionID: number) => {
        setSaving(true);
        try {
            await updateCollectionParent(collection, parentCollectionID);
            await onRemotePull();
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
            <DialogTitle>{t("move_album")}</DialogTitle>
            <DialogContent>
                <List>
                    <ListItemButton
                        disabled={
                            saving ||
                            currentParentID == NestedAlbumHierarchy.rootParentID
                        }
                        onClick={() =>
                            void moveTo(NestedAlbumHierarchy.rootParentID)
                        }
                    >
                        <ListItemText primary={t("move_album_to_root")} />
                    </ListItemButton>
                    {parents.map((parent) => (
                        <ListItemButton
                            key={parent.id}
                            disabled={saving || parent.id == currentParentID}
                            onClick={() => void moveTo(parent.id)}
                        >
                            <ListItemText
                                primary={
                                    collectionByID.get(parent.id)?.name ??
                                    t("albums")
                                }
                            />
                        </ListItemButton>
                    ))}
                </List>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>{t("cancel")}</Button>
            </DialogActions>
        </Dialog>
    );
};
