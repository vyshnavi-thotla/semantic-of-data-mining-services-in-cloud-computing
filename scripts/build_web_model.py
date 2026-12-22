"""Train the diabetes model for the web version of the app.

Uses the same data, split and settings as main.py, then writes:
  netlify/model/forest.mjs  the trained trees, read by netlify/functions/predict.mts
  site/model.json           dataset size and accuracy, shown on the web page
"""

import json
from pathlib import Path

import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent


def export_forest(rf, features):
    """Flatten every tree into shared arrays.

    A split node's left child is always the next node, so only the right child
    is stored. Leaves have feature -1 and hold the tree's vote in `right`.
    """
    roots, feature, threshold, right = [], [], [], []
    for estimator in rf.estimators_:
        tree = estimator.tree_
        offset = len(feature)
        roots.append(offset)
        for node in range(tree.node_count):
            left_child = int(tree.children_left[node])
            if left_child == -1:
                votes = tree.value[node][0]
                if votes.max() != 1:
                    raise SystemExit("A leaf has a split vote, which this export can't store.")
                feature.append(-1)
                threshold.append(0)
                right.append(int(rf.classes_[votes.argmax()]))
            else:
                if left_child != node + 1:
                    raise SystemExit("Unexpected tree layout from scikit-learn.")
                feature.append(int(tree.feature[node]))
                threshold.append(float(tree.threshold[node]))
                right.append(offset + int(tree.children_right[node]))
    return {
        "features": features,
        "roots": roots,
        "feature": feature,
        "threshold": threshold,
        "right": right,
    }


def main():
    dataset = pd.read_csv(ROOT / "dataset" / "diabetes.csv")
    y = dataset["Outcome"]
    X = dataset.drop(["Outcome"], axis=1)
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.1, random_state=0)

    rf = RandomForestClassifier(n_estimators=500, random_state=42)
    rf.fit(X_train, y_train)
    accuracy = accuracy_score(y_test, rf.predict(X_test))

    forest_path = ROOT / "netlify" / "model" / "forest.mjs"
    forest_path.parent.mkdir(parents=True, exist_ok=True)
    forest = json.dumps(export_forest(rf, list(X.columns)), separators=(",", ":"))
    forest_path.write_text(f"export default {forest}\n")

    summary = {
        "records": len(dataset),
        "training": len(X_train),
        "testing": len(X_test),
        "accuracy": accuracy,
        "trees": len(rf.estimators_),
    }
    (ROOT / "site" / "model.json").write_text(json.dumps(summary) + "\n")
    print(f"Trained {summary['trees']} trees, accuracy {accuracy:.1%} on {len(X_test)} test records")


if __name__ == "__main__":
    main()
