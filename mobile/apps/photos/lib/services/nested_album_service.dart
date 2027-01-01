import "package:photos/core/configuration.dart";
import "package:photos/models/collection/collection.dart";
import "package:photos/models/collection/nested_album_hierarchy.dart";
import "package:photos/models/metadata/collection_magic.dart";
import "package:photos/services/collections_service.dart";

class NestedAlbumService {
  static NestedAlbumNode nodeFromCollection(Collection collection, int userID) {
    final owned = collection.isOwner(userID);
    return NestedAlbumNode(
      id: collection.id,
      ownerID: collection.owner.id,
      type: collection.type.name,
      parentCollectionID: owned ? collection.parentCollectionID : 0,
      visibility: collection.isHidden()
          ? 2
          : collection.isArchived()
          ? 1
          : 0,
      isSystem:
          collection.type == CollectionType.favorites ||
          collection.type == CollectionType.uncategorized ||
          collection.isDefaultHidden() ||
          collection.isQuickLinkCollection(),
    );
  }

  static List<NestedAlbumNode> nodesFromCollections(
    List<Collection> collections,
    int userID,
  ) {
    return collections
        .map((collection) => nodeFromCollection(collection, userID))
        .toList();
  }

  static List<Collection> rootCollections(
    List<Collection> collections, {
    required bool searching,
  }) {
    final userID = Configuration.instance.getUserID();
    if (userID == null || searching) return collections;
    final nodes = nodesFromCollections(collections, userID);
    final rootIDs = nodes
        .where((node) => NestedAlbumHierarchy.isRoot(node, nodes, userID))
        .map((node) => node.id)
        .toSet();
    return collections
        .where((collection) => rootIDs.contains(collection.id))
        .toList();
  }

  static List<Collection> childCollections(Collection parent) {
    final userID = Configuration.instance.getUserID();
    if (userID == null) return [];
    final collections = CollectionsService.instance.getCollectionsForUI(
      includedShared: true,
    );
    final nodes = nodesFromCollections(collections, userID);
    final childIDs = NestedAlbumHierarchy.children(
      parent.id,
      nodes,
      userID,
    ).map((node) => node.id).toSet();
    return collections
        .where((collection) => childIDs.contains(collection.id))
        .toList();
  }

  static int effectiveParentID(Collection collection) {
    final userID = Configuration.instance.getUserID();
    if (userID == null) return 0;
    final collections = CollectionsService.instance.getCollectionsForUI(
      includedShared: true,
    );
    final nodes = nodesFromCollections(collections, userID);
    return NestedAlbumHierarchy.effectiveParentID(
      nodeFromCollection(collection, userID),
      NestedAlbumHierarchy.nodesByID(nodes),
      userID,
    );
  }

  static Future<void> moveAlbum(
    Collection collection,
    int parentCollectionID,
  ) async {
    if (!canMove(collection, parentCollectionID)) {
      throw ArgumentError("That album cannot be moved there");
    }
    await setParent(collection, parentCollectionID);
  }

  static Future<void> setParent(Collection collection, int parentCollectionID) {
    return CollectionsService.instance.updateMagicMetadata(collection, {
      parentCollectionIDKey: parentCollectionID,
    });
  }

  static Future<void> unparentChildren(Collection collection) async {
    final userID = Configuration.instance.getUserID();
    if (userID == null || !collection.isOwner(userID)) return;
    final nextParentID = effectiveParentID(collection);
    for (final child in childCollections(collection)) {
      await setParent(child, nextParentID);
    }
  }

  static bool canMove(Collection collection, int parentCollectionID) {
    final userID = Configuration.instance.getUserID();
    if (userID == null) return false;
    final collections = CollectionsService.instance.getCollectionsForUI(
      includedShared: true,
    );
    return NestedAlbumHierarchy.canMove(
      collection.id,
      parentCollectionID,
      nodesFromCollections(collections, userID),
      userID,
    );
  }

  static Collection? parentCollection(int parentCollectionID) {
    for (final collection in CollectionsService.instance.getCollectionsForUI(
      includedShared: true,
    )) {
      if (collection.id == parentCollectionID) return collection;
    }
    return null;
  }

  static bool canCreateUnder(int parentCollectionID) {
    final userID = Configuration.instance.getUserID();
    if (userID == null) return false;
    final parent = parentCollection(parentCollectionID);
    if (parent == null) return false;
    final collections = CollectionsService.instance.getCollectionsForUI(
      includedShared: true,
    );
    final nodes = nodesFromCollections(collections, userID);
    final parentNode = nodeFromCollection(parent, userID);
    if (!NestedAlbumHierarchy.canNest(parentNode, userID)) return false;
    return NestedAlbumHierarchy.depth(parent.id, nodes, userID) + 1 <=
        NestedAlbumHierarchy.maxDepth;
  }
}
