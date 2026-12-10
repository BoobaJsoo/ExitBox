# Data strategy

The catalog is independently authored reference data with eight bilingual categories and 56 product types. Category attributes describe practical fields to collect. The demo data consists of constructed transactions and uniquely tracked fictional inventory. Operational pricing comes from staff quotes and validated database snapshots.

The **市场参考价** admin page reads the **毕业季样本** worksheet in `outputs/exitbox-market-reference/campus-prices.xlsx` whenever the page is loaded. Preserve the header names, save changes to this file and refresh. Deployments can set `MARKET_REFERENCE_XLSX` to another server-local path. Blank, invalid and duplicate rows are skipped. The quote screen shows matching rows as historical evidence for staff review.

The initial workbook contains 13 observations selected from public reports of university graduation sales. It distinguishes reported asking prices from reported purchases. The collection excludes ranges without individual prices, mixed bundles without a clear description, newly bought supplies, donations and personal contact details. The business English textbook and past-paper set is kept as one reported bundle. No representative market estimate is derived from this sample.

- Beijing University, old books and an English exam reference book. [Peking University News, 2011](https://news.pku.edu.cn/xwzh/129-204689.htm) · [China News, 2014](https://www.chinanews.com/edu/2014/06-18/6291349.shtml)
- East China Jiaotong University, tennis racket and desk lamp. [ECJTU News, 2016](https://xw.ecjtu.edu.cn/info/1046/7136.htm)
- Changsha University, fan, storage box and English materials bundle. [Changsha Evening News via Rednet, 2019](https://cs.rednet.cn/content/2019/06/28/5620216.html)
- Henan University of Technology, desk lamp, English materials, mirror and denim top. [Public report, 2024](https://www.sohu.com/a/784278775_121443915)
- Wuhan Institute of Technology, book and keyboard. [WIT News, 2025](https://news.wit.edu.cn/info/1251/363821.htm)

## Supplied research files

The supplied README describes anonymized 2020–2024 campus activity and declares CC BY-NC-SA 4.0. Author identity, representative sampling, rights and authenticity could not be independently established. The supplied README remains with the files under `data/research`. These files are excluded from operational seeds, trained models and public assets.

| File | Claimed count | Parsed data rows |
| --- | ---: | ---: |
| users.csv | 3,000 | 3,000 |
| products.csv | 8,000 | 8,000 |
| transactions.csv | 12,000 | 3,972 |
| reviews.csv | 6,000 | 2,828 |

The seven category counts range from 1,103 to 1,187. Used/new ratios cluster by recorded condition, with common rounded ratios around 0.30–0.32 for 6成新 and around 0.90–0.91 for 99新. This is consistent with a condition-based price generation rule, though the exact process is unknown. Of 3,972 transaction rows, 3,214 match flooring the listed transaction price after applying the recorded percentage discount. All 592 cancelled and 552 refunding rows refer to products labeled sold. All completed transactions also refer to products labeled sold. The apparent disagreement may reflect workflow semantics or construction of the dataset. These findings limit its use as evidence of actual completed sales.

## External research registry

| Dataset | Possible use | Permissions and limits |
| --- | --- | --- |
| Amazon Berkeley Objects | Image-based categorization benchmark | CC BY 4.0 with required attribution on the current registry. Contains catalog assets with no campus resale evidence. [Source](https://registry.opendata.aws/amazon-berkeley-objects/) |
| Mercari Price Suggestion | Historical benchmark comparison | Competition-specific terms limit use to the competition. Exclude pending separate permission. [Source](https://www.kaggle.com/c/mercari-price-suggestion-challenge/rules) |
| WDC Products | Product entity matching benchmark | Public research benchmark drawn from web offers. Verify dataset and upstream reuse terms before copying records. [Source](https://webdatacommons.org/largescaleproductcorpus/wdc-products/) |
| M5Product | Multimodal category and retrieval research | Dataset-specific terms apply. Review research and commercial-use restrictions before use. [Source](https://xiaodongsuper.github.io/M5Product_dataset/terms_of_use.html) |
| Olist Brazilian E-Commerce | Order and fulfillment analytics exercises | CC BY-NC-SA 4.0. Different geography, time period and channel. Authorized non-commercial research only. [Source](https://www.kaggle.com/olistbr/brazilian-ecommerce/home/) |

No external dataset contents were incorporated. Review provenance and written terms before any future use.
