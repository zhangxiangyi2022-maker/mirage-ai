using System;
using System.Threading;
using System.Windows.Forms;

namespace MirageAI
{
    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            bool selfTest = false;
            string previewOut = null;

            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--self-test") selfTest = true;
                else if (args[i] == "--render-preview" && i + 1 < args.Length)
                {
                    previewOut = args[i + 1];
                    i++;
                }
            }

            if (selfTest)
            {
                return SelfTests.RunAll();
            }

            if (!string.IsNullOrEmpty(previewOut))
            {
                MirageSettings ms = SettingsStore.Load();
                MirageStudioWindow.RenderShowcasePreviewPng(previewOut, ms);
                return 0;
            }

            bool createdNew;
            using (Mutex m = new Mutex(true, @"Local\MirageAI_SingleInstance_V1", out createdNew))
            {
                EventWaitHandle wake = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\MirageAI_Wakeup_V1");
                if (!createdNew)
                {
                    wake.Set();
                    return 0;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                AppDomain.CurrentDomain.ProcessExit += delegate
                {
                    DesktopWindowEngine.RestoreAllModifiedWindows();
                };
                TrayController ctrl = new TrayController(wake);
                Application.Run(ctrl);
                DesktopWindowEngine.RestoreAllModifiedWindows();
                return 0;
            }
        }
    }
}
