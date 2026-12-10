//------BIG THANKS TO SISTRO FOR THIS !!!!!--------

var getPayload = function(payload, onLoadEndCallback) {
  var req = new XMLHttpRequest();
  req.open('GET', payload);
  req.responseType = "arraybuffer";
  req.timeout = 120000;
  req.onload = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.onerror = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.ontimeout = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.send();
}

var sendPayload = function(url, data, onLoadEndCallback) {
  var req = new XMLHttpRequest();
  req.open("POST", url, true);
  req.timeout = 120000;
  req.onload = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.onerror = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.ontimeout = function (event) {
      if (onLoadEndCallback) onLoadEndCallback(req, event);
  };
  req.send(data);
}

// ELF payloads are written to BinLoader as-is; raw shellcode loading would
// not work for them.
export function sendElfPayload(file, onDone) {
  onDone = onDone || function () {};
  const PS4IP = "127.0.0.1";

  const statusReq = new XMLHttpRequest();
  statusReq.open("POST", `http://${PS4IP}:9090/status`);
  statusReq.timeout = 5000;
  statusReq.onload = function () {
    let responseJson = null;
    try {
      responseJson = JSON.parse(statusReq.responseText);
    } catch (e) {
      responseJson = null;
    }

    if (!responseJson || responseJson.status !== "ready") {
      onDone(false, responseJson && responseJson.status === "busy"
        ? "BinLoader is busy. Wait a moment and try again."
        : "BinLoader is not running. Start Bin-Loader first.");
      return;
    }

    getPayload(file, function (req) {
      if (req.status !== 200 || !req.response) {
        onDone(false, `Could not read ${file}.`);
        return;
      }

      sendPayload(`http://${PS4IP}:9090`, req.response, function (res) {
        onDone(res.status === 200, res.status === 200 ? "" : `BinLoader returned ${res.status}.`);
      });
    });
  };
  statusReq.onerror = function () {
    onDone(false, "BinLoader is not running. Start Bin-Loader first.");
  };
  statusReq.ontimeout = function () {
    onDone(false, "BinLoader is not responding.");
  };
  statusReq.send();
}

//Load payloads with GoldHEN

function Loadpayloadlocal(PLfile){ //Loading Payload via Payload Param.
    var PS4IP = "127.0.0.1";

	// First do an initial check to see if the BinLoader server is running, ready or busy.
	var req = new XMLHttpRequest();
    req.open("POST", `http://${PS4IP}:9090/status`);
		req.onerror = function(){
			//alert("Cannot Load Payload Because The BinLoader Server Is Not Running");//<<If server is not running, alert message.
            //ServerStatus("Cannot Load Payload Because The BinLoader Server Is Not Running");
            Loadpayloadonline(PLfile);
			return;
		};
		req.onload = function(){
			var responseJson = null;
			try {
				responseJson = JSON.parse(req.responseText);
			} catch (e) {
				responseJson = null;
			}
			if (responseJson && responseJson.status == "ready"){
		    getPayload(PLfile, function (req) {
				if ((req.status === 200 || req.status === 304) && req.response) {
				    //Sending bins via IP POST Method
                    sendPayload(`http://${PS4IP}:9090`, req.response, function (req) {
                        if (req.status === 200) {
                            //alert("Payload sent !");
                        }else{
                            //alert('Payload not sent !');
                            setTimeout(() => {
                                Loadpayloadonline(PLfile);
                            }, 3000); // 3 seconds delay
                            return;
                        }
                    })
                } else {
                    Loadpayloadonline(PLfile);
                }
			});
			} else if (responseJson && responseJson.status == "busy") {
				alert("Cannot Load Payload Because The BinLoader Server Is Busy");//<<If server is busy, alert message.
				return;
		  } else {
				// Server not reachable or not responding with JSON.
				Loadpayloadonline(PLfile);
		  }
	  };
		req.send();
  }

//--------------------------------------------------

//------Payloads--------

// Load Payloads with exploit

async function Loadpayloadonline(PLfile) {
    window.payload_path = PLfile;

    // The kernel is already patched, so load the payload right away.
    if (window.__psfreeKernelPatched) {
        window.__psfreeJailbreakRunning = true;
        try {
            const lapse = await import('../psfree/lapse.mjs');
            lapse.LoadPayload().catch((e) => {
                console.error("Failed to load payload:", e);
                window.__psfreeJailbreakRunning = false;
            });
        } catch (e) {
            console.error("Failed to load payload module:", e);
            window.__psfreeJailbreakRunning = false;
        }
        return;
    }

    // Otherwise stop further payload clicks and start the exploit. The
    // exploit will pick up window.payload_path when it finishes.
    window.__psfreeJailbreakRunning = true;
    import('../psfree/alert.mjs').catch(() => {
        window.__psfreeJailbreakRunning = false;
    });
}

// Payloads

// Dumpers

export function load_AppDumper(){
    Loadpayloadlocal("./payloads/Bins/Dumper/app-dumper.bin");
}

export function load_KernelDumper(){
    Loadpayloadlocal("./payloads/Bins/Dumper/kernel-dumper.bin");
}

export function load_VTXDumper(){
    Loadpayloadlocal("./payloads/Bins/Dumper/ps4-dumper-vtx-900.bin");
}

export function load_ModuleDumper(){
    Loadpayloadlocal("./payloads/Bins/Dumper/module-dumper.bin");

}


// Tools

export function load_PS4Debug(){
    Loadpayloadlocal("./payloads/Bins/Tools/ps4debug.bin");
}

export function load_App2USB(){
    Loadpayloadlocal("./payloads/Bins/Tools/app2usb.bin");
}


export function load_BackupDB(){
    Loadpayloadlocal("./payloads/Bins/Tools/backup.bin");
}

export function load_RestoreDB(){
    Loadpayloadlocal("./payloads/Bins/Tools/restore.bin");
}

export function load_DisableASLR(){
    Loadpayloadlocal("./payloads/Bins/Tools/disable-aslr.bin");
}

export function load_DisableUpdates(){
    Loadpayloadlocal("./payloads/Bins/Tools/disable-updates.bin");
}

export function load_EnableUpdates(){
    Loadpayloadlocal("./payloads/Bins/Tools/enable-updates.bin");
}

export function load_ExitIDU(){
    Loadpayloadlocal("./payloads/Bins/Tools/exit-idu.bin");
}
  
export function load_FTP(){
    Loadpayloadlocal("./payloads/Bins/Tools/ftp.bin");
}
  
export function load_HistoryBlocker(){
    Loadpayloadlocal("./payloads/Bins/Tools/history-blocker.bin");
}
  
export function load_RIFRenamer(){
    Loadpayloadlocal("./payloads/Bins/Tools/rif-renamer.bin");
}

export function load_ToDex(){
    Loadpayloadlocal("./payloads/Bins/Tools/ToDex.bin");
}

export function load_ToDev(){
    Loadpayloadlocal("./payloads/Bins/Tools/ToDev.bin");
}

export function load_ToKratos(){
    Loadpayloadlocal("./payloads/Bins/Tools/ToKratos.bin");
}

export function load_ToCex(){
    Loadpayloadlocal("./payloads/Bins/Tools/ToCex.bin");
}

export function load_KernelClock(){
    Loadpayloadlocal("./payloads/Bins/Tools/kernel-clock.bin");
}

export function load_PermanentUART(){
    Loadpayloadlocal("./payloads/Bins/Tools/permanent-uart.bin");
}

export function load_PUPDecrypt(){
    Loadpayloadlocal("./payloads/Bins/Tools/pup-decrypt.bin");
}

// Linux

export function load_Linux(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-1gb.bin`);
}

export function load_Linux2gb(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-2gb.bin`);
}

export function load_Linux3gb(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-3gb.bin`);
}

export function load_Linux4gb(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-4gb.bin`);
}

// Linux-PRO

export function load_Linux_PRO(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-1gb-pro.bin`);
}

export function load_Linux2gb_PRO(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-2gb-pro.bin`);
}

export function load_Linux3gb_PRO(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-3gb-pro.bin`);
}

export function load_Linux4gb_PRO(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-4gb-pro.bin`);
}

// Linux-Baikal

export function load_Linux_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-1gb-baikal.bin`);
}

export function load_Linux2gb_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-2gb-baikal.bin`);
}

export function load_Linux3gb_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-3gb-baikal.bin`);
}

export function load_Linux4gb_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-4gb-baikal.bin`);
}

// Linux-Baikal-PRO

export function load_Linux_PRO_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-1gb-pro-baikal.bin`);
}

export function load_Linux2gb_PRO_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-2gb-pro-baikal.bin`);
}

export function load_Linux3gb_PRO_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-3gb-pro-baikal.bin`);
}

export function load_Linux4gb_PRO_Baikal(){
    Loadpayloadlocal(`./payloads/Bins/Linux/fw${ps4fw}/payload-${ps4fw}-4gb-pro-baikal.bin`);
}

// PSFree Fix

export function load_PSFreeFix(){
    const Confirmation = confirm("Are you sure you want to install the PSFree Fix? This will overwrite any existing files.");
    if (Confirmation) {
        Loadpayloadlocal("./payloads/Bins/Tools/ps4-psfree-fix.bin");
    }
}
