# Museum images

The index names each image by its address at the museum. The datahub does not send that address to the browser. It shows the image from `/museum-image?src=<address>`, which looks for our own copy and asks the museum only when there is none.

| variable          | what it holds                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `IMAGE_HOSTS`     | The museums' image servers, separated by commas: `images.museum.example,iiif.example.org` |
| `IMAGE_STORE_URL` | The folder with the copies: `https://copies.example.org/image-cache`. Optional            |

**`IMAGE_HOSTS` has to be set, or no museum image is shown.** An address at any other server is refused with 400, so nobody can use the datahub to fetch something else. A new museum in the index needs its server added here.

Without `IMAGE_STORE_URL` every image comes from the museum.

- The copy of an image is at `<IMAGE_STORE_URL>/<server>/<sha256 of the address>`. P-322 fills the folder with a separate worker, `cdn-worker`.
- A museum gets ten seconds. After that, and after any other failure, the visitor sees that the image could not be loaded. That answer is never kept.
- An image may be kept for seven days, by the browser and by whatever is in front of the datahub.
- A failure is logged as `upstream image response failed for <address> <status or reason>`.

`scripts/verify-museum-images.mjs` checks a running datahub; `scripts/verify-image.sh` runs it on every image before it is published.
