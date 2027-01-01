import "package:flutter_test/flutter_test.dart";
import "package:photos/models/collection/nested_album_hierarchy.dart";

NestedAlbumNode node(
  int id, {
  int parentCollectionID = 0,
  int ownerID = 1,
  String type = "album",
  int visibility = 0,
  bool isSystem = false,
}) {
  return NestedAlbumNode(
    id: id,
    ownerID: ownerID,
    type: type,
    parentCollectionID: parentCollectionID,
    visibility: visibility,
    isSystem: isSystem,
  );
}

void main() {
  const userID = 1;

  test("treats albums without a parent as roots", () {
    final albums = [node(1), node(2)];
    expect(NestedAlbumHierarchy.isRoot(albums[0], albums, userID), isTrue);
    expect(NestedAlbumHierarchy.children(0, albums, userID).map((n) => n.id), [
      1,
      2,
    ]);
  });

  test("supports multi-level nesting", () {
    final albums = [
      node(1),
      node(2, parentCollectionID: 1),
      node(3, parentCollectionID: 2),
    ];
    expect(NestedAlbumHierarchy.ancestors(3, albums, userID).map((n) => n.id), [
      1,
      2,
    ]);
    expect(NestedAlbumHierarchy.depth(3, albums, userID), 2);
  });

  test("prevents cycles", () {
    final albums = [
      node(1),
      node(2, parentCollectionID: 1),
      node(3, parentCollectionID: 2),
    ];
    expect(NestedAlbumHierarchy.canMove(1, 3, albums, userID), isFalse);
    expect(NestedAlbumHierarchy.canMove(1, 1, albums, userID), isFalse);
    expect(NestedAlbumHierarchy.canMove(3, 1, albums, userID), isTrue);
  });

  test("shows albums whose parent is missing at the root", () {
    final albums = [node(2, parentCollectionID: 99)];
    expect(
      NestedAlbumHierarchy.effectiveParentID(
        albums[0],
        NestedAlbumHierarchy.nodesByID(albums),
        userID,
      ),
      0,
    );
  });

  test("shows albums whose stored parents form a cycle at the root", () {
    final albums = [
      node(1, parentCollectionID: 2),
      node(2, parentCollectionID: 1),
    ];
    expect(
      NestedAlbumHierarchy.effectiveParentID(
        albums[0],
        NestedAlbumHierarchy.nodesByID(albums),
        userID,
      ),
      0,
    );
    expect(NestedAlbumHierarchy.isRoot(albums[0], albums, userID), isTrue);
    expect(NestedAlbumHierarchy.canMove(1, 2, albums, userID), isFalse);
  });

  test("does not nest shared or system albums", () {
    final albums = [
      node(1),
      node(2, parentCollectionID: 1, ownerID: 2),
      node(3, parentCollectionID: 1, type: "favorites", isSystem: true),
    ];
    expect(NestedAlbumHierarchy.children(1, albums, userID), isEmpty);
    expect(NestedAlbumHierarchy.canMove(2, 1, albums, userID), isFalse);
  });
}
