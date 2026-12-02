"""Generates data.js: the point layouts and the real SVM fits the animation draws.

Run:  python3 build_data.py
"""
import json

import numpy as np
from sklearn.datasets import make_moons
from sklearn.svm import SVC

N = 45        # points per class
LIM = 3.0     # the plot spans [-LIM, LIM] on both axes
RCUT = 1.38   # radius where the separating plane cuts the lifted bowl
GRID = 201    # resolution of the exported RBF decision surface
rng = np.random.default_rng(11)


def spaced(sample, n, min_dist):
    """Rejection-sample n points that stay at least min_dist apart."""
    pts = []
    while len(pts) < n:
        p = sample()
        if all(np.hypot(*(p - q)) >= min_dist for q in pts):
            pts.append(p)
    return np.array(pts)


def by_angle(pts, centre):
    return np.argsort(np.arctan2(pts[:, 1] - centre[1], pts[:, 0] - centre[0]))


# ---- layout 0: two tidy clusters, separable by a straight line -------------
gap_dir = np.array([1.0, 0.75]) / np.hypot(1.0, 0.75)


def cluster(centre, sign):
    def sample():
        while True:
            p = rng.normal(centre, 0.62)
            if np.all(np.abs(p) < 2.6) and sign * (p @ gap_dir) >= 0.5:
                return p
    return spaced(sample, N, 0.2)


A0, B0 = cluster([-1.3, -0.9], -1), cluster([1.3, 0.9], +1)
X0 = np.vstack([A0, B0])
y = np.array([-1] * N + [1] * N)

lin = SVC(kernel="linear", C=1e6).fit(X0, y)
w, b = lin.coef_[0], lin.intercept_[0]
norm = np.hypot(*w)
normal, offset, margin = w / norm, -b / norm, 1 / norm
theta = float(np.arctan2(normal[1], normal[0]))
support = [int(i) for i in np.where(np.abs(lin.decision_function(X0)) < 1 + 1e-3)[0]]
assert (lin.predict(X0) == y).all()

# other straight lines that also separate the clusters, just with a narrower gap
cands = []
for delta_deg, frac in [(24, 0.5), (-22, 0.42), (10, 0.6)]:
    delta = np.radians(delta_deg)
    while True:
        th = theta + delta
        n = np.array([np.cos(th), np.sin(th)])
        lo, hi = (A0 @ n).max(), (B0 @ n).min()
        if hi - lo > 0.55:      # keep a visible gap on both sides
            break
        delta *= 0.85
    cands.append({"th": float(th), "c": float(lo + frac * (hi - lo))})

# ---- layout 1: one class surrounds the other --------------------------------
def disc():
    r, a = 0.95 * np.sqrt(rng.random()), rng.random() * 2 * np.pi
    return np.array([r * np.cos(a), r * np.sin(a)])


def annulus():
    r, a = rng.uniform(1.85, 2.5), rng.random() * 2 * np.pi
    return np.array([r * np.cos(a), r * np.sin(a)])


A1, B1 = spaced(disc, N, 0.2), spaced(annulus, N, 0.3)
# pair each cluster point with a target at a similar angle, so the morph does not tangle
A1 = A1[by_angle(A1, [0, 0])][np.argsort(by_angle(A0, A0.mean(0)))]
B1 = B1[by_angle(B1, [0, 0])][np.argsort(by_angle(B0, B0.mean(0)))]
X1 = np.vstack([A1, B1])
assert (np.hypot(*A1.T).max() < RCUT < np.hypot(*B1.T).min())

# ten points (five per class) used to illustrate "one number per pair"
pick = [int(i) for i in np.linspace(0, N - 1, 5).astype(int)]
pick += [N + i for i in pick]

# ---- layout 2: two moons, separated by a real RBF-kernel SVM ---------------
Xm, ym = make_moons(n_samples=2 * N, noise=0.09, random_state=4)
Xm = np.column_stack([(Xm[:, 0] - 0.5) * 1.5, (Xm[:, 1] - 0.25) * 2.1])
X2 = np.vstack([Xm[ym == 0], Xm[ym == 1]])
rbf = SVC(kernel="rbf", gamma=0.9, C=10).fit(X2, y)
assert (rbf.predict(X2) == y).all()
axis = np.linspace(-LIM, LIM, GRID)
gx, gy = np.meshgrid(axis, axis)          # row index = y, column index = x
surface = rbf.decision_function(np.column_stack([gx.ravel(), gy.ravel()]))

r4 = lambda arr: [[round(float(v), 4) for v in p] for p in arr]
data = {
    "lim": LIM,
    "rcut": RCUT,
    "cls": [0] * N + [1] * N,
    "L0": r4(X0), "L1": r4(X1), "L2": r4(X2),
    "lin": {"th": theta, "c": float(offset), "m": float(margin), "sv": support, "cands": cands},
    "pick": pick,
    "rbf": {"g": GRID, "f": [round(float(v), 5) for v in surface]},
}
with open("data.js", "w") as fh:
    fh.write("window.DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")

print(f"linear SVM: margin half-width {margin:.3f}, {len(support)} support vectors {support}")
print("candidate lines:", [(round(np.degrees(c['th'] - theta), 1), round(c['c'], 2)) for c in cands])
print(f"RBF SVM: {len(rbf.support_)} support vectors, intercept {rbf.intercept_[0]:.3f}, surface {surface.min():.2f}..{surface.max():.2f}")
