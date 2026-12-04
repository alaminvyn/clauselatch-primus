# ClauseLatch user guide

## Review a tender amendment

1. Open [ClauseLatch](https://clauselatch.vercel.app/) and select an archived procurement.
2. Read the material-change notice and the verified before-and-after table. Archive dates are shown in UK time. Use the official register to check for newer notices.
3. To replay the internal approval lifecycle, open the Northern Ireland example, complete the preparation checklist, and approve the earlier historical snapshot.
4. Select **Apply amendment**. The original approval is invalidated. Review the new release, select **Mark amendment reviewed**, and reapprove the amended snapshot. Updating a checklist after sign-off suspends approval until an explicit reapproval.
5. In the Essex example the signed UK12 notice stops preparation for lot 1. A review cannot approve that terminated scope.

## Discover official notices

Select **Discover**, enter a Find a Tender OCID such as `ocds-h6vhtk-064b01`, and select **Look up**. The returned notice chronology is ordinary official discovery data. Use **Open signed case** when the archive has evidence for that procurement.

## Export and independently verify

Select **Export evidence** to download the active signed snapshot and its local preparation state. After applying an amendment, the receipt includes both source proofs. In **Verify evidence**, choose or drop the JSON file. The verifier checks the signatures and replays the classification and local approval binding without modifying workspace data. The same package can be verified offline using `pnpm verify /path/to/evidence.json`.
