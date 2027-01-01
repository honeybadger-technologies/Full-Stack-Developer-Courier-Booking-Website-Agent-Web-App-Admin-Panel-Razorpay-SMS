import { describe, expect, it } from "vitest";
import { splitGst } from "./gst";

describe("splitGst", () => {
  it("splits intra-state GST into CGST and SGST that sum to the total", () => {
    expect(splitGst(20701, "07", "Delhi")).toEqual({ cgst_paise: 10350, sgst_paise: 10351, igst_paise: 0 });
  });
  it("charges IGST across states", () => {
    expect(splitGst(20700, "07", "Haryana")).toEqual({ cgst_paise: 0, sgst_paise: 0, igst_paise: 20700 });
  });
  it("treats an unknown state as inter-state", () => {
    expect(splitGst(100, "07", "Atlantis").igst_paise).toBe(100);
  });
});
