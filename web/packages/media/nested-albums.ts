import { CollectionSubType, type Collection } from "./collection";
import { ItemVisibility } from "./file-metadata";

export interface NestedAlbumNode {
    id: number;
    ownerID: number;
    type: string;
    parentCollectionID: number;
    visibility: number;
    isSystem: boolean;
}

// Owner-only album nesting stored in encrypted private magic metadata.
class NestedAlbumHierarchyImpl {
    readonly rootParentID = 0;
    readonly maxDepth = 32;

    parentID(collection: Collection): number {
        const parentCollectionID =
            collection.magicMetadata?.data.parentCollectionID;
        return typeof parentCollectionID == "number" && parentCollectionID > 0
            ? parentCollectionID
            : this.rootParentID;
    }

    nodeFromCollection(
        collection: Collection,
        userID: number,
    ): NestedAlbumNode {
        const owned = collection.owner.id == userID;
        const visibility = owned
            ? (collection.magicMetadata?.data.visibility ??
              ItemVisibility.visible)
            : (collection.sharedMagicMetadata?.data.visibility ??
              ItemVisibility.visible);
        return {
            id: collection.id,
            ownerID: collection.owner.id,
            type: collection.type,
            parentCollectionID: owned
                ? this.parentID(collection)
                : this.rootParentID,
            visibility,
            isSystem:
                collection.type == "favorites" ||
                collection.type == "uncategorized" ||
                collection.magicMetadata?.data.subType ==
                    CollectionSubType.defaultHidden ||
                collection.magicMetadata?.data.subType ==
                    CollectionSubType.quicklink,
        };
    }

    nodesFromCollections(
        collections: readonly Collection[],
        userID: number,
    ): NestedAlbumNode[] {
        return collections.map((collection) =>
            this.nodeFromCollection(collection, userID),
        );
    }

    canNest(node: NestedAlbumNode, userID: number): boolean {
        return (
            node.ownerID == userID &&
            !node.isSystem &&
            (node.type == "album" || node.type == "folder")
        );
    }

    nodesByID(nodes: readonly NestedAlbumNode[]) {
        return new Map(nodes.map((node) => [node.id, node]));
    }

    // Missing, foreign, hidden-mismatched, or cyclic parents resolve to root
    // so albums never disappear from the library.
    effectiveParentID(
        node: NestedAlbumNode,
        nodesByID: Map<number, NestedAlbumNode>,
        userID: number,
    ): number {
        if (!this.canNest(node, userID)) {
            return this.rootParentID;
        }
        const parent = nodesByID.get(node.parentCollectionID);
        if (
            !parent ||
            parent.id == node.id ||
            !this.canNest(parent, userID) ||
            parent.visibility != node.visibility
        ) {
            return this.rootParentID;
        }
        if (this.wouldCreateCycle(node.id, parent.id, nodesByID, userID)) {
            return this.rootParentID;
        }
        return parent.id;
    }

    wouldCreateCycle(
        albumID: number,
        parentID: number,
        nodesByID: Map<number, NestedAlbumNode>,
        userID: number,
    ): boolean {
        if (parentID == this.rootParentID) return false;
        if (parentID == albumID) return true;
        const seen = new Set<number>([albumID]);
        let currentID = parentID;
        while (currentID != this.rootParentID) {
            if (seen.has(currentID)) return true;
            seen.add(currentID);
            const current = nodesByID.get(currentID);
            if (!current || !this.canNest(current, userID)) {
                return false;
            }
            // Walk stored parent IDs so cycle detection cannot recurse through
            // effectiveParentID, which itself asks whether a cycle exists.
            currentID = current.parentCollectionID;
        }
        return false;
    }

    ancestors(
        albumID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): NestedAlbumNode[] {
        const nodesByID = this.nodesByID(nodes);
        const ancestors: NestedAlbumNode[] = [];
        const seen = new Set<number>([albumID]);
        let current = nodesByID.get(albumID);
        while (current) {
            const parentID = this.effectiveParentID(current, nodesByID, userID);
            if (parentID == this.rootParentID) break;
            if (seen.has(parentID)) break;
            const parent = nodesByID.get(parentID);
            if (!parent) break;
            ancestors.unshift(parent);
            seen.add(parentID);
            current = parent;
        }
        return ancestors;
    }

    children(
        parentID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): NestedAlbumNode[] {
        const nodesByID = this.nodesByID(nodes);
        return nodes.filter(
            (node) =>
                this.effectiveParentID(node, nodesByID, userID) == parentID,
        );
    }

    descendantIDs(
        albumID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): Set<number> {
        const descendants = new Set<number>();
        const queue = [albumID];
        while (queue.length) {
            const currentID = queue.pop()!;
            for (const child of this.children(currentID, nodes, userID)) {
                if (descendants.has(child.id)) continue;
                descendants.add(child.id);
                queue.push(child.id);
            }
        }
        return descendants;
    }

    depth(
        albumID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): number {
        return this.ancestors(albumID, nodes, userID).length;
    }

    subtreeHeight(
        albumID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): number {
        const children = this.children(albumID, nodes, userID);
        if (!children.length) return 0;
        return (
            1 +
            Math.max(
                ...children.map((child) =>
                    this.subtreeHeight(child.id, nodes, userID),
                ),
            )
        );
    }

    canMove(
        albumID: number,
        parentID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): boolean {
        const nodesByID = this.nodesByID(nodes);
        const album = nodesByID.get(albumID);
        if (!album || !this.canNest(album, userID)) {
            return false;
        }
        if (parentID == this.rootParentID) return true;
        const parent = nodesByID.get(parentID);
        if (
            !parent ||
            !this.canNest(parent, userID) ||
            parent.visibility != album.visibility
        ) {
            return false;
        }
        if (this.wouldCreateCycle(albumID, parentID, nodesByID, userID)) {
            return false;
        }
        const nextDepth =
            this.depth(parentID, nodes, userID) +
            1 +
            this.subtreeHeight(albumID, nodes, userID);
        return nextDepth <= this.maxDepth;
    }

    eligibleParents(
        albumID: number,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): NestedAlbumNode[] {
        return nodes.filter((node) =>
            this.canMove(albumID, node.id, nodes, userID),
        );
    }

    isRoot(
        node: NestedAlbumNode,
        nodes: readonly NestedAlbumNode[],
        userID: number,
    ): boolean {
        return (
            this.effectiveParentID(node, this.nodesByID(nodes), userID) ==
            this.rootParentID
        );
    }
}

export const NestedAlbumHierarchy = new NestedAlbumHierarchyImpl();
