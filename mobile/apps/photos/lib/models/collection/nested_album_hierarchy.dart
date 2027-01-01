class NestedAlbumNode {
  final int id;
  final int ownerID;
  final String type;
  final int parentCollectionID;
  final int visibility;
  final bool isSystem;

  const NestedAlbumNode({
    required this.id,
    required this.ownerID,
    required this.type,
    required this.parentCollectionID,
    required this.visibility,
    required this.isSystem,
  });
}

class NestedAlbumHierarchy {
  static const int rootParentID = 0;
  static const int maxDepth = 32;

  static bool canNest(NestedAlbumNode node, int userID) {
    return node.ownerID == userID &&
        !node.isSystem &&
        (node.type == "album" || node.type == "folder");
  }

  static Map<int, NestedAlbumNode> nodesByID(List<NestedAlbumNode> nodes) {
    return {for (final node in nodes) node.id: node};
  }

  static int effectiveParentID(
    NestedAlbumNode node,
    Map<int, NestedAlbumNode> nodesByID,
    int userID,
  ) {
    if (!canNest(node, userID)) {
      return rootParentID;
    }
    final parent = nodesByID[node.parentCollectionID];
    if (parent == null ||
        parent.id == node.id ||
        !canNest(parent, userID) ||
        parent.visibility != node.visibility) {
      return rootParentID;
    }
    if (wouldCreateCycle(node.id, parent.id, nodesByID, userID)) {
      return rootParentID;
    }
    return parent.id;
  }

  static bool wouldCreateCycle(
    int albumID,
    int parentID,
    Map<int, NestedAlbumNode> nodesByID,
    int userID,
  ) {
    if (parentID == rootParentID) return false;
    if (parentID == albumID) return true;
    final seen = <int>{albumID};
    var currentID = parentID;
    while (currentID != rootParentID) {
      if (!seen.add(currentID)) return true;
      final current = nodesByID[currentID];
      if (current == null || !canNest(current, userID)) return false;
      // Walk stored parent IDs so cycle detection cannot recurse through
      // effectiveParentID, which itself asks whether a cycle exists.
      currentID = current.parentCollectionID;
    }
    return false;
  }

  static List<NestedAlbumNode> children(
    int parentID,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    final byID = nodesByID(nodes);
    return nodes
        .where((node) => effectiveParentID(node, byID, userID) == parentID)
        .toList();
  }

  static List<NestedAlbumNode> ancestors(
    int albumID,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    final byID = nodesByID(nodes);
    final result = <NestedAlbumNode>[];
    final seen = <int>{albumID};
    var current = byID[albumID];
    while (current != null) {
      final parentID = effectiveParentID(current, byID, userID);
      if (parentID == rootParentID || !seen.add(parentID)) break;
      final parent = byID[parentID];
      if (parent == null) break;
      result.insert(0, parent);
      current = parent;
    }
    return result;
  }

  static int depth(int albumID, List<NestedAlbumNode> nodes, int userID) {
    return ancestors(albumID, nodes, userID).length;
  }

  static int subtreeHeight(
    int albumID,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    final nested = children(albumID, nodes, userID);
    if (nested.isEmpty) return 0;
    return 1 +
        nested
            .map((child) => subtreeHeight(child.id, nodes, userID))
            .reduce((a, b) => a > b ? a : b);
  }

  static bool canMove(
    int albumID,
    int parentID,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    final byID = nodesByID(nodes);
    final album = byID[albumID];
    if (album == null || !canNest(album, userID)) {
      return false;
    }
    if (parentID == rootParentID) return true;
    final parent = byID[parentID];
    if (parent == null ||
        !canNest(parent, userID) ||
        parent.visibility != album.visibility) {
      return false;
    }
    if (wouldCreateCycle(albumID, parentID, byID, userID)) {
      return false;
    }
    final nextDepth =
        depth(parentID, nodes, userID) +
        1 +
        subtreeHeight(albumID, nodes, userID);
    return nextDepth <= maxDepth;
  }

  static List<NestedAlbumNode> eligibleParents(
    int albumID,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    return nodes
        .where((node) => canMove(albumID, node.id, nodes, userID))
        .toList();
  }

  static bool isRoot(
    NestedAlbumNode node,
    List<NestedAlbumNode> nodes,
    int userID,
  ) {
    return effectiveParentID(node, nodesByID(nodes), userID) == rootParentID;
  }
}
