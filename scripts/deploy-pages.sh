#!/bin/sh
# web/ をビルドして gh-pages ブランチに積み、origin へ push する（GitHub Pages の公開元）。
# 現在のブランチと作業ツリーは変更しない。未コミットの変更もビルドに含まれる。
set -eu

cd "$(git rev-parse --show-toplevel)"

# プロジェクトサイトは /リポジトリ名/ の下で配信される。独自ドメインなら BASE_PATH=/ を指定する
base=${BASE_PATH:-/$(basename "$(git remote get-url origin)" .git)/}

npm --prefix web run build -- --base="$base"
# GitHub 側の Jekyll 処理を止める
touch web/dist/.nojekyll
find web/dist -name .DS_Store -delete

git_dir=$(git rev-parse --absolute-git-dir)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

parent=""
if git ls-remote --exit-code --heads origin gh-pages >/dev/null; then
  git fetch -q origin gh-pages
  parent=$(git rev-parse FETCH_HEAD)
fi

# 一時的な index を使い、web/dist の中身だけからコミットを作る
tree=$(
  cd web/dist
  export GIT_INDEX_FILE="$tmp/index"
  git --git-dir="$git_dir" --work-tree=. add -A .
  git --git-dir="$git_dir" write-tree
)

if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then
  echo "公開内容に変更はありません"
  exit 0
fi

source=$(git rev-parse --short HEAD)
[ -z "$(git status --porcelain -- web)" ] || source="$source と未コミットの変更"
message=${DEPLOY_MESSAGE:-"deploy: $source から作成"}

commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$message")
git push origin "$commit:refs/heads/gh-pages"
