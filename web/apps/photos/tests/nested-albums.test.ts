import type { Collection } from "ente-media/collection";
import { NestedAlbumHierarchy } from "ente-media/nested-albums";
import { describe, expect, test } from "vitest";

const userID = 1;

const collection = (
    id: number,
    parentCollectionID = 0,
    overrides: Partial<Collection> = {},
): Collection => ({
    id,
    owner: { id: userID },
    key: "key",
    name: `Album ${id}`,
    type: "album",
    sharees: [],
    publicURLs: [],
    updationTime: id,
    magicMetadata: parentCollectionID
        ? { version: 1, count: 1, data: { parentCollectionID } }
        : undefined,
    ...overrides,
});

const nodes = (collections: Collection[]) =>
    NestedAlbumHierarchy.nodesFromCollections(collections, userID);

describe("NestedAlbumHierarchy", () => {
    test("treats missing parent metadata as a root album", () => {
        const albums = nodes([collection(1), collection(2)]);
        expect(NestedAlbumHierarchy.isRoot(albums[0]!, albums, userID)).toBe(
            true,
        );
        expect(
            NestedAlbumHierarchy.children(0, albums, userID).map(
                ({ id }) => id,
            ),
        ).toEqual([1, 2]);
    });

    test("nests albums under a parent and supports multiple levels", () => {
        const albums = nodes([
            collection(1),
            collection(2, 1),
            collection(3, 2),
        ]);
        expect(
            NestedAlbumHierarchy.children(1, albums, userID).map(
                ({ id }) => id,
            ),
        ).toEqual([2]);
        expect(
            NestedAlbumHierarchy.ancestors(3, albums, userID).map(
                ({ id }) => id,
            ),
        ).toEqual([1, 2]);
        expect(NestedAlbumHierarchy.depth(3, albums, userID)).toBe(2);
    });

    test("prevents cycles when moving an album into its descendant", () => {
        const albums = nodes([
            collection(1),
            collection(2, 1),
            collection(3, 2),
        ]);
        expect(NestedAlbumHierarchy.canMove(1, 3, albums, userID)).toBe(false);
        expect(NestedAlbumHierarchy.canMove(1, 1, albums, userID)).toBe(false);
        expect(NestedAlbumHierarchy.canMove(3, 1, albums, userID)).toBe(true);
        expect(NestedAlbumHierarchy.canMove(2, 0, albums, userID)).toBe(true);
    });

    test("surfaces albums whose parent is missing so they never disappear", () => {
        const albums = nodes([collection(2, 99)]);
        expect(
            NestedAlbumHierarchy.effectiveParentID(
                albums[0]!,
                NestedAlbumHierarchy.nodesByID(albums),
                userID,
            ),
        ).toBe(0);
    });

    test("does not nest incoming shared albums or system collections", () => {
        const albums = nodes([
            collection(1),
            collection(2, 1, { owner: { id: 2 } }),
            collection(3, 1, { type: "favorites" }),
        ]);
        expect(
            NestedAlbumHierarchy.children(1, albums, userID).map(
                ({ id }) => id,
            ),
        ).toEqual([]);
        expect(NestedAlbumHierarchy.isRoot(albums[1]!, albums, userID)).toBe(
            true,
        );
        expect(NestedAlbumHierarchy.canMove(2, 1, albums, userID)).toBe(false);
    });

    test("surfaces albums whose stored parents form a cycle", () => {
        const albums = nodes([collection(1, 2), collection(2, 1)]);
        expect(
            NestedAlbumHierarchy.effectiveParentID(
                albums[0]!,
                NestedAlbumHierarchy.nodesByID(albums),
                userID,
            ),
        ).toBe(0);
        expect(
            NestedAlbumHierarchy.effectiveParentID(
                albums[1]!,
                NestedAlbumHierarchy.nodesByID(albums),
                userID,
            ),
        ).toBe(0);
        expect(NestedAlbumHierarchy.isRoot(albums[0]!, albums, userID)).toBe(
            true,
        );
        expect(NestedAlbumHierarchy.canMove(1, 2, albums, userID)).toBe(false);
    });

    test("keeps hidden albums nested only under hidden parents", () => {
        const albums = nodes([
            collection(1),
            collection(2, 1, {
                magicMetadata: {
                    version: 1,
                    count: 2,
                    data: { parentCollectionID: 1, visibility: 2 },
                },
            }),
        ]);
        expect(
            NestedAlbumHierarchy.effectiveParentID(
                albums[1]!,
                NestedAlbumHierarchy.nodesByID(albums),
                userID,
            ),
        ).toBe(0);
    });
});
