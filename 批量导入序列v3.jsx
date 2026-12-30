// 批量导入EXR/PNG序列 v3.0.0
// 适用于Adobe After Effects，兼容旧版本AE，支持中文路径

(function() {
    if (app.project === null) {
        alert("请先打开一个After Effects项目。");
        return;
    }

    function trimString(str) {
        return typeof str === "string" ? str.replace(/^\s+|\s+$/g, "") : str;
    }

    function cleanPath(path) {
        path = trimString(path || "");
        path = path.replace(/^["']|["']$/g, "");
        path = path.replace(/\\/g, "/");
        return path.replace(/\/+$/, "");
    }

    // 唯一的设置界面
    var settingsWin = new Window("dialog", "批量导入序列 v3.0.0");
    settingsWin.orientation = "column";
    settingsWin.alignChildren = "fill";
    settingsWin.spacing = 12;
    settingsWin.margins = 16;

    var folderGroup = settingsWin.add("group");
    folderGroup.orientation = "column";
    folderGroup.alignChildren = "fill";
    folderGroup.add("statictext", undefined, "源文件夹（包含EXR或PNG序列）：");

    var pathGroup = folderGroup.add("group");
    var pathInput = pathGroup.add("edittext", undefined, "");
    pathInput.preferredSize.width = 360;
    pathInput.active = true;
    var browseButton = pathGroup.add("button", undefined, "浏览...");

    var optionsGroup = settingsWin.add("panel", undefined, "导入选项");
    optionsGroup.orientation = "column";
    optionsGroup.alignChildren = "left";
    optionsGroup.margins = 15;

    var fpsGroup = optionsGroup.add("group");
    fpsGroup.add("statictext", undefined, "帧率 (fps)：");
    var fpsInput = fpsGroup.add("edittext", undefined, "25");
    fpsInput.preferredSize.width = 70;

    var singleFrameCheck = optionsGroup.add("checkbox", undefined, "同时导入单帧文件");
    var keepStructureCheck = optionsGroup.add("checkbox", undefined, "在项目面板中保持源文件夹结构");
    keepStructureCheck.value = true;

    var buttonGroup = settingsWin.add("group");
    buttonGroup.alignment = "right";
    var importButton = buttonGroup.add("button", undefined, "开始导入", {name: "ok"});
    buttonGroup.add("button", undefined, "取消", {name: "cancel"});

    browseButton.onClick = function() {
        var initialFolder = new Folder(cleanPath(pathInput.text));
        var selected = initialFolder.exists ? initialFolder.selectDialog("选择源文件夹") : Folder.selectDialog("选择源文件夹");
        if (selected) pathInput.text = selected.fsName;
    };

    var rootFolder = null;
    var fps = 25;
    var importSingleFrames = false;
    var keepFolderStructure = true;

    importButton.onClick = function() {
        rootFolder = new Folder(cleanPath(pathInput.text));
        if (!rootFolder.exists) {
            alert("请选择有效的源文件夹。");
            return;
        }

        var inputFps = parseFloat(fpsInput.text);
        if (isNaN(inputFps) || inputFps <= 0) {
            alert("请输入大于0的有效帧率。");
            return;
        }

        fps = inputFps;
        importSingleFrames = singleFrameCheck.value;
        keepFolderStructure = keepStructureCheck.value;
        settingsWin.close(1);
    };

    if (settingsWin.show() !== 1) return;

    // ExtendScript 的 name 可能是 URI 编码。只解码一次，导入仍使用原始文件对象。
    function getItemName(item) {
        var name = item.name;
        try {
            return decodeURIComponent(name);
        } catch (e) {
            return name;
        }
    }

    // 递归扫描EXR和PNG文件
    var allFiles = [];

    function getFilesRecursively(folder, relativePath) {
        var files = folder.getFiles();
        for (var i = 0; i < files.length; i++) {
            var file = files[i];
            if (file instanceof Folder) {
                if (!file.hidden && file.name !== "." && file.name !== "..") {
                    var folderName = getItemName(file);
                    var childPath = relativePath ? relativePath + "/" + folderName : folderName;
                    getFilesRecursively(file, childPath);
                }
            } else if (file instanceof File && !file.hidden) {
                var fileName = getItemName(file);
                var match = fileName.match(/\.(exr|png)$/i);
                if (match) {
                    allFiles.push({
                        file: file,
                        relativePath: relativePath,
                        ext: match[0].toLowerCase(),
                        fileName: fileName
                    });
                }
            }
        }
    }

    getFilesRecursively(rootFolder, "");

    if (allFiles.length === 0) {
        alert("源文件夹及其子文件夹中没有EXR或PNG文件。");
        return;
    }

    // 按所在文件夹、文件名前缀和扩展名识别序列
    var sequenceGroups = {};
    for (var i = 0; i < allFiles.length; i++) {
        var item = allFiles[i];
        var baseName = item.fileName.substring(0, item.fileName.length - item.ext.length);
        var match = baseName.match(/(.*?)(\d+)$/);
        var prefix = match ? match[1] : baseName;
        var groupKey = item.relativePath + "\n" + prefix + item.ext;

        if (!sequenceGroups[groupKey]) {
            sequenceGroups[groupKey] = {
                files: [],
                ext: item.ext,
                baseName: prefix,
                folderPath: item.relativePath
            };
        }

        sequenceGroups[groupKey].files.push({
            file: item.file,
            frameNum: match ? parseInt(match[2], 10) : null,
            name: item.fileName
        });
    }

    var sequences = [];
    for (var key in sequenceGroups) {
        var seq = sequenceGroups[key];
        if (seq.files.length >= 2 || importSingleFrames) {
            seq.files.sort(function(a, b) {
                if (a.frameNum !== null && b.frameNum !== null) {
                    return a.frameNum - b.frameNum;
                }
                return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
            });
            sequences.push(seq);
        }
    }

    if (sequences.length === 0) {
        alert("未找到可导入的EXR或PNG序列。");
        return;
    }

    app.beginUndoGroup("批量导入序列");

    var rootProjectFolder = app.project.items.addFolder(getItemName(rootFolder));
    var folderMap = {};
    var importedCount = 0;
    var failedCount = 0;

    function getProjectFolder(relativePath) {
        if (!keepFolderStructure || !relativePath) return rootProjectFolder;

        var currentFolder = rootProjectFolder;
        var parts = relativePath.split("/");
        var currentPath = "";

        for (var i = 0; i < parts.length; i++) {
            currentPath += "/" + parts[i];
            if (!folderMap[currentPath]) {
                folderMap[currentPath] = currentFolder.items.addFolder(parts[i]);
            }
            currentFolder = folderMap[currentPath];
        }
        return currentFolder;
    }

    for (var s = 0; s < sequences.length; s++) {
        var seq = sequences[s];
        try {
            var importOptions = new ImportOptions(seq.files[0].file);
            importOptions.sequence = seq.files.length > 1;
            importOptions.forceAlphabetical = true;

            var footage = app.project.importFile(importOptions);
            if (footage && footage instanceof FootageItem) {
                footage.mainSource.conformFrameRate = fps;
                footage.name = seq.baseName + seq.ext;
                footage.parentFolder = getProjectFolder(seq.folderPath);
                importedCount++;
            } else {
                failedCount++;
            }
        } catch (e) {
            failedCount++;
        }
    }

    app.endUndoGroup();

    alert("导入完成：成功 " + importedCount + " 个" + (failedCount ? "，失败 " + failedCount + " 个。" : "。"));
})();

