From the repository root, run the showcase checks with:

```sh
(cd gpt-6.2-astra && npm ci && npm test && npm run verify:browser)
```

To repeat the link check from the repository root, run the following in Bash with an authenticated GitHub CLI. It checks the fourth cell of each row and the permalink in GitHub’s HTML for each destination.

```bash
set -eu
cd gpt-6.2-astra
repo=liangruibupt/beyond-text-frontier-model-showcase
for entry in '01-turbofan 使用方法' '02-cloud-tram 玩法与操作'; do
  read -r dir heading <<< "$entry"
  cell=$(awk -F'|' -v row="${dir:0:2}" '$2 ~ "^ "row" " {print $5}' README.md)
  test "$cell" = " [$heading]($dir/README.md#$heading) "
  html=$(gh api -H 'Accept: application/vnd.github.html+json' "repos/$repo/contents/gpt-6.2-astra/$dir/README.md")
  grep -o "id=\"user-content-$heading\"[^>]*href=\"#$heading\"" <<< "$html"
done
```

The screenshot shows the updated table rendered from GitHub’s Markdown API HTML in local Chromium with local thumbnails and table styling. The anchor check verifies the destinations against GitHub’s rendered headings. It does not exercise scrolling in GitHub’s web interface.
The first browser run timed out on the turbofan Previous button. The unchanged suite passed on retry.
