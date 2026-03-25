import { useState } from "react";
import { useLocation, useRoute, Link } from "wouter";
import Papa from "papaparse";
import { Navbar } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useImportLineItems } from "@/hooks/use-line-items";
import { ArrowLeft, Loader2, UploadCloud, FileSpreadsheet, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function CsvImport() {
  const [, params] = useRoute("/jobs/:id/import");
  const jobId = parseInt(params?.id || "0");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const importLineItems = useImportLineItems();
  
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any[]>([]);
  const [summary, setSummary] = useState<{ imported: number, assigned: number, placeholder: number } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);

    Papa.parse(selected, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setPreview(results.data.slice(0, 5));
      }
    });
  };

  const handleImport = () => {
    if (!file) return;

    importLineItems.mutate({ id: jobId, data: { file } }, {
      onSuccess: (data) => {
        setSummary(data);
        toast({ title: "Import Successful" });
      },
      onError: (err) => {
        toast({ title: "Import Failed", description: err.message, variant: "destructive" });
      }
    });
  };

  const downloadSample = () => {
    const headers = "trade,description,quantity,unit,price_per_unit,assigned_contractor_name\nFraming,Interior framing,1,lot,4500.00,John Builder\nElectrical,Rough in,1,lot,3200.00,TBD";
    const blob = new Blob([headers], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_line_items.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  if (summary) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-20 flex flex-col items-center">
          <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-6 shadow-inner border border-green-200">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-display font-bold text-slate-900 mb-2">Import Complete</h1>
          <p className="text-lg text-slate-600 mb-8 text-center">Successfully processed {summary.imported} line items from your CSV file.</p>
          
          <div className="grid grid-cols-2 gap-4 w-full max-w-md mb-8">
            <div className="bg-white p-4 rounded-xl border border-slate-200 text-center shadow-sm">
              <div className="text-3xl font-bold text-primary mb-1">{summary.assigned}</div>
              <div className="text-sm text-slate-500 font-medium">Assigned</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 text-center shadow-sm">
              <div className="text-3xl font-bold text-accent mb-1">{summary.placeholder}</div>
              <div className="text-sm text-slate-500 font-medium">Placeholders</div>
            </div>
          </div>

          <Button size="lg" onClick={() => setLocation(`/jobs/${jobId}`)}>Return to Job Details</Button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <Link href={`/jobs/${jobId}`} className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-primary mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Job
        </Link>

        <div className="mb-8 flex justify-between items-end">
          <div>
            <h1 className="text-3xl font-display font-bold text-slate-900 tracking-tight">Import Line Items</h1>
            <p className="mt-2 text-slate-600">Upload a CSV file to quickly build out your statement of work.</p>
          </div>
          <Button variant="outline" onClick={downloadSample} className="bg-white">
            <FileSpreadsheet className="w-4 h-4 mr-2" /> Download Sample
          </Button>
        </div>

        <Card className="border-slate-200 shadow-xl shadow-slate-200/50 mb-8 overflow-hidden">
          <div className="p-8 sm:p-12 text-center bg-slate-50/50 border-b border-dashed border-slate-200">
            <input 
              type="file" 
              id="csv-upload" 
              className="hidden" 
              accept=".csv"
              onChange={handleFileChange}
            />
            <label 
              htmlFor="csv-upload"
              className="cursor-pointer inline-flex flex-col items-center justify-center w-full max-w-md mx-auto p-8 border-2 border-dashed border-primary/30 rounded-2xl bg-white hover:bg-primary/5 hover:border-primary/50 transition-colors"
            >
              <UploadCloud className="w-12 h-12 text-primary/60 mb-4" />
              <span className="text-lg font-semibold text-slate-900 mb-1">Click to select CSV file</span>
              <span className="text-sm text-slate-500">or drag and drop here</span>
              {file && (
                <div className="mt-6 inline-flex items-center bg-green-50 text-green-700 px-3 py-1.5 rounded-full text-sm font-medium border border-green-200">
                  <CheckCircle2 className="w-4 h-4 mr-1.5" />
                  {file.name}
                </div>
              )}
            </label>
          </div>

          {preview.length > 0 && (
            <CardContent className="p-0">
              <div className="bg-slate-900 text-white px-6 py-3 text-sm font-medium flex justify-between items-center">
                <span>Previewing first {preview.length} rows</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b text-slate-500 font-medium">
                    <tr>
                      {Object.keys(preview[0]).map(key => (
                        <th key={key} className="px-6 py-3">{key}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50/50">
                        {Object.values(row).map((val: any, j) => (
                          <td key={j} className="px-6 py-3 text-slate-700 truncate max-w-[200px]">{val}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-6 bg-slate-50 border-t flex justify-end gap-4">
                <Button variant="outline" onClick={() => { setFile(null); setPreview([]); }} className="bg-white">
                  Cancel
                </Button>
                <Button onClick={handleImport} disabled={importLineItems.isPending} className="shadow-md">
                  {importLineItems.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UploadCloud className="w-4 h-4 mr-2" />}
                  Confirm Import
                </Button>
              </div>
            </CardContent>
          )}
        </Card>
      </main>
    </div>
  );
}
