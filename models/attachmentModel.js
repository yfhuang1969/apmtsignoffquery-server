const dbService = require('../services/bpmDBService');

exports.getAttachmentsByDocNo = async (docNo) => {
  const sql = `
    SELECT
      RIGHT(CAST(b.subject AS NVARCHAR(MAX)), 17) AS 單號,
      LOWER(
        SUBSTRING(CAST(d.OID AS VARCHAR(36)),1,8) + '-' +
        SUBSTRING(CAST(d.OID AS VARCHAR(36)),9,4) + '-' +
        SUBSTRING(CAST(d.OID AS VARCHAR(36)),13,4) + '-' +
        SUBSTRING(CAST(d.OID AS VARCHAR(36)),17,4) + '-' +
        SUBSTRING(CAST(d.OID AS VARCHAR(36)),21,12)
      ) AS 文件OID,
      d.physicalName,
      'BPM\\wildfly-15.0.0.Final\\modules\\NaNa\\DocServer\\document\\attachment\\' +
      ca.path + '\\' + d.physicalName + '.' + d.extentionName AS 檔案路徑,
      d.logicalName AS 檔案名稱,
      d.extentionName AS 檔案類型
    FROM [BPM].[dbo].[FormInstance] a
    JOIN [BPM].[dbo].[LocalRelevantData] c
        ON a.OID = c.valueOID
    JOIN [BPM].[dbo].[NoCmDocument] d
        ON a.OID = d.formInstanceOID
    JOIN [BPM].[dbo].[ProcessInstance] b
        ON c.containerOID = b.contextOID

    CROSS APPLY (
        -- 去頭(前2字元) + 去尾(奇數長度去1字元、偶數長度去2字元)
        -- 公式: LEN-4+LEN%2  → 奇數:LEN-3, 偶數:LEN-4
        SELECT SUBSTRING(
            d.physicalName,
            3,
            LEN(d.physicalName) - 4 + LEN(d.physicalName) % 2
        ) AS s
    ) p
    CROSS APPLY (
        SELECT REVERSE(p.s) AS rs
    ) r
    OUTER APPLY (
        SELECT STRING_AGG(x.part, '\\') WITHIN GROUP (ORDER BY x.idx) AS path
        FROM (
            SELECT
                v.n AS idx,
                REVERSE(SUBSTRING(r.rs, v.n * 2 - 1, 2)) AS part
            FROM (
                SELECT TOP (LEN(r.rs)/2)
                       ROW_NUMBER() OVER (ORDER BY number) AS n
                FROM master..spt_values
                WHERE type = 'P'
            ) v
        ) x
    ) ca
    WHERE b.subject LIKE N'%${docNo}%'
    ORDER BY d.logicalName
  `;

  const result = await dbService.query(sql);
  return result;
};
