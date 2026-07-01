// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * title: Crowdfunding - 众筹融资系统
 * notice: 实现项目发布、资金筹集、资金释放等核心功能
 * dev: 支持里程碑式资金释放和早鸟奖励
 */
contract Crowdfunding {
    // ============ 枚举定义 ============
    enum ProjectStatus { Active, Success, Failed }
    enum MilestoneStatus { Pending, Completed, Released }

    // ============ 结构体定义 ============
    struct Milestone {
        string description;         // 里程碑描述
        uint256 amount;             // 该里程碑对应金额
        uint256 deadline;           // 里程碑截止时间
        MilestoneStatus status;     // 里程碑状态
    }

    struct Project {
        uint256 id;                 // 项目唯一ID
        address payable creator;    // 项目发起人
        string name;                // 项目名称
        string description;         // 项目描述
        uint256 goal;               // 众筹目标金额(wei)
        uint256 deadline;           // 截止时间(时间戳)
        uint256 currentBalance;     // 当前已筹金额
        uint256 contributorCount;   // 捐赠人数
        uint256 totalContributed;   // 累计捐款总额（永不减少）
        ProjectStatus status;       // 项目状态
        Milestone[] milestones;     // 里程碑列表
        uint256 totalReleased;      // 已释放给创建者的金额
        uint256 createdAt;          // 创建时间
    }

    struct ContributionInfo {
        address contributor;
        uint256 amount;
        uint256 timestamp;
    }

    // ============ 状态变量 ============
    uint256 public projectCount;
    mapping(uint256 => Project) public projects;
    mapping(uint256 => mapping(address => uint256)) public contributions; // 每个项目每个用户的捐款
    mapping(uint256 => address[]) private contributorList;                // 每个项目的捐款人列表
    mapping(uint256 => mapping(address => bool)) public hasContributed;   // 是否捐过款
    mapping(uint256 => mapping(address => bool)) public hasRefunded;      // 是否已退款

    // 早鸟奖励：前3位捐赠者
    uint256 public constant EARLY_BIRD_LIMIT = 3;
    mapping(uint256 => mapping(address => bool)) public isEarlyBird;
    mapping(uint256 => uint256) public earlyBirdCount;

    // ============ 事件定义 ============
    event ProjectCreated(
        uint256 indexed projectId,
        address indexed creator,
        string name,
        uint256 goal,
        uint256 deadline
    );
    event ContributionMade(
        uint256 indexed projectId,
        address indexed contributor,
        uint256 amount,
        bool isEarlyBird
    );
    event ProjectFinalized(uint256 indexed projectId, ProjectStatus status);
    event FundsClaimed(uint256 indexed projectId, address indexed creator, uint256 amount);
    event RefundClaimed(uint256 indexed projectId, address indexed contributor, uint256 amount);
    event MilestoneCompleted(uint256 indexed projectId, uint256 milestoneIndex);
    event MilestoneFundsReleased(uint256 indexed projectId, uint256 milestoneIndex, uint256 amount);

    // ============ 修饰器 ============
    modifier projectExists(uint256 _projectId) {
        require(_projectId > 0 && _projectId <= projectCount, unicode"项目不存在");
        _;
    }

    modifier onlyCreator(uint256 _projectId) {
        require(projects[_projectId].creator == msg.sender, unicode"只有项目发起人可以操作");
        _;
    }

    modifier projectActive(uint256 _projectId) {
        require(projects[_projectId].status == ProjectStatus.Active, unicode"项目不在活跃状态");
        require(block.timestamp <= projects[_projectId].deadline, unicode"项目已截止");
        _;
    }

    // ============ 核心函数 ============

    /**
     * notice: 创建新的众筹项目
     * param: _name 项目名称
     * param: _description 项目描述
     * param: _goal 众筹目标金额(wei)
     * param: _durationDays 众筹持续时间(天)
     * param: _useMilestones 是否启用里程碑（true=30%/30%/40%三阶段）
     */
    function createProject(
        string memory _name,
        string memory _description,
        uint256 _goal,
        uint256 _durationDays
    ) public {
        require(bytes(_name).length > 0, unicode"项目名称不能为空");
        require(_goal > 0, unicode"目标金额必须大于0");
        require(_durationDays > 0, unicode"持续时间必须大于0");

        projectCount++;
        uint256 projectId = projectCount;

        Project storage newProject = projects[projectId];
        newProject.id = projectId;
        newProject.creator = payable(msg.sender);
        newProject.name = _name;
        newProject.description = _description;
        newProject.goal = _goal;
        newProject.deadline = block.timestamp + (_durationDays * 1 days);
        newProject.currentBalance = 0;
        newProject.contributorCount = 0;
        newProject.totalContributed = 0;
        newProject.status = ProjectStatus.Active;
        newProject.totalReleased = 0;
        newProject.createdAt = block.timestamp;

        // 自动生成里程碑：60%目标金额，达标时可提取其中一半（30%）
        uint256 milestoneAmount = (_goal * 60) / 100;
        newProject.milestones.push(Milestone({
            description: unicode"目标60%→提取30%",
            amount: milestoneAmount,
            deadline: newProject.deadline,
            status: MilestoneStatus.Pending
        }));

        emit ProjectCreated(projectId, msg.sender, _name, _goal, newProject.deadline);
    }

    /**
     * notice: 为项目捐款
     * param: _projectId 项目ID
     */
    function contribute(uint256 _projectId)
        public
        payable
        projectExists(_projectId)
        projectActive(_projectId)
    {
        require(msg.value > 0, unicode"捐款金额必须大于0");

        Project storage project = projects[_projectId];

        // 记录早鸟
        bool earlyBird = false;
        if (earlyBirdCount[_projectId] < EARLY_BIRD_LIMIT) {
            earlyBirdCount[_projectId]++;
            isEarlyBird[_projectId][msg.sender] = true;
            earlyBird = true;
        }

        // 首次捐款记录
        if (!hasContributed[_projectId][msg.sender]) {
            hasContributed[_projectId][msg.sender] = true;
            contributorList[_projectId].push(msg.sender);
            project.contributorCount++;
        }

        contributions[_projectId][msg.sender] += msg.value;
        project.currentBalance += msg.value;
        project.totalContributed += msg.value;

        emit ContributionMade(_projectId, msg.sender, msg.value, earlyBird);
    }

    /**
     * notice: 项目结算 - 在截止日期后任何人都可以调用
     * param: _projectId 项目ID
     */
    function finalizeProject(uint256 _projectId)
        public
        projectExists(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, unicode"项目不在活跃状态");
        require(block.timestamp > project.deadline, unicode"项目尚未截止");

        if (project.totalContributed >= project.goal) {
            project.status = ProjectStatus.Success;
        } else {
            project.status = ProjectStatus.Failed;
        }

        emit ProjectFinalized(_projectId, project.status);
    }

    /**
     * notice: 内部函数：完成第一个待处理的里程碑
     */
    function _completeFirstMilestone(uint256 _projectId) private {
        Project storage project = projects[_projectId];
        Milestone[] storage milestones = project.milestones;
        for (uint256 i = 0; i < milestones.length; i++) {
            if (milestones[i].status == MilestoneStatus.Pending) {
                milestones[i].status = MilestoneStatus.Completed;
                emit MilestoneCompleted(_projectId, i);
                return;
            }
        }
    }

    /**
     * notice: 创建者提取资金（无里程碑直接提取全部，有里程碑提取已完成里程碑的金额）
     * param: _projectId 项目ID
     */
    function claimFunds(uint256 _projectId)
        public
        projectExists(_projectId)
        onlyCreator(_projectId)
    {
        Project storage project = projects[_projectId];
        require(
            project.status == ProjectStatus.Active || project.status == ProjectStatus.Success,
            unicode"项目未成功且不在进行中"
        );

        uint256 claimable = 0;

        // 处理已完成但未释放的里程碑
        Milestone[] storage milestones = project.milestones;
        for (uint256 i = 0; i < milestones.length; i++) {
            if (milestones[i].status == MilestoneStatus.Completed) {
                uint256 releaseAmount = milestones[i].amount / 2; // 60%一半=30%
                claimable += releaseAmount;
                milestones[i].status = MilestoneStatus.Released;
                emit MilestoneFundsReleased(_projectId, i, releaseAmount);
            }
        }

        // 项目成功后，提取剩余全部余额（含未被里程碑覆盖的部分）
        if (project.status == ProjectStatus.Success) {
            uint256 remaining = project.currentBalance - claimable;
            claimable += remaining;
        }

        require(claimable > 0, unicode"没有可提取的资金");
        require(claimable <= project.currentBalance, unicode"可提取金额超过余额");

        project.currentBalance -= claimable;
        project.totalReleased += claimable;

        (bool success, ) = project.creator.call{value: claimable}("");
        require(success, unicode"资金转账失败");

        emit FundsClaimed(_projectId, project.creator, claimable);
    }

    /**
     * notice: 捐赠者退款（项目失败后）
     * param: _projectId 项目ID
     */
    function refund(uint256 _projectId)
        public
        projectExists(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Failed, unicode"项目未失败，无法退款");
        require(hasContributed[_projectId][msg.sender], unicode"您未向此项目捐款");
        require(!hasRefunded[_projectId][msg.sender], unicode"已经退款过了");

        uint256 contributed = contributions[_projectId][msg.sender];
        require(contributed > 0, unicode"退款金额为0");

        // 退款 = (总捐款 - 预先提款) × (个人捐款 / 总捐款)
        // 不依赖currentBalance，退款顺序不影响每人所得
        uint256 refundPool = project.totalContributed - project.totalReleased;
        uint256 refundAmount = (contributed * refundPool) / project.totalContributed;
        require(refundAmount <= project.currentBalance, unicode"合约余额不足");

        hasRefunded[_projectId][msg.sender] = true;
        project.currentBalance -= refundAmount;
        contributions[_projectId][msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: refundAmount}("");
        require(success, unicode"退款转账失败");

        emit RefundClaimed(_projectId, msg.sender, refundAmount);
    }

    /**
     * notice: 创建者确认里程碑完成（仅当项目成功且达到里程碑截止时间）
     * param: _projectId 项目ID
     * param: _milestoneIndex 里程碑索引
     */
    function completeMilestone(uint256 _projectId, uint256 _milestoneIndex)
        public
        projectExists(_projectId)
        onlyCreator(_projectId)
    {
        Project storage project = projects[_projectId];
        require(project.status == ProjectStatus.Active, unicode"项目不在活跃状态");
        require(_milestoneIndex < project.milestones.length, unicode"里程碑索引无效");

        Milestone storage milestone = project.milestones[_milestoneIndex];
        require(milestone.status == MilestoneStatus.Pending, unicode"里程碑已完成或已释放");
        require(project.currentBalance >= milestone.amount, unicode"未达到里程碑金额（需筹到60%）");

        milestone.status = MilestoneStatus.Completed;
        emit MilestoneCompleted(_projectId, _milestoneIndex);
    }

    // ============ 查询函数 ============

    /**
     * notice: 获取所有项目列表
     * return: 项目ID数组和项目信息数组
     */
    function getAllProjects() public view returns (
        uint256[] memory ids,
        address[] memory creators,
        string[] memory names,
        string[] memory descriptions,
        uint256[] memory goals,
        uint256[] memory deadlines,
        uint256[] memory balances,
        uint256[] memory contributorCounts,
        ProjectStatus[] memory statuses
    ) {
        uint256 count = projectCount;
        ids = new uint256[](count);
        creators = new address[](count);
        names = new string[](count);
        descriptions = new string[](count);
        goals = new uint256[](count);
        deadlines = new uint256[](count);
        balances = new uint256[](count);
        contributorCounts = new uint256[](count);
        statuses = new ProjectStatus[](count);

        for (uint256 i = 1; i <= count; i++) {
            Project storage p = projects[i];
            ids[i - 1] = p.id;
            creators[i - 1] = p.creator;
            names[i - 1] = p.name;
            descriptions[i - 1] = p.description;
            goals[i - 1] = p.goal;
            deadlines[i - 1] = p.deadline;
            balances[i - 1] = p.currentBalance;
            contributorCounts[i - 1] = p.contributorCount;
            statuses[i - 1] = p.status;
        }
    }

    /**
     * notice: 获取项目详情
     */
    function getProject(uint256 _projectId)
        public
        view
        projectExists(_projectId)
        returns (
            uint256 id,
            address creator,
            string memory name,
            string memory description,
            uint256 goal,
            uint256 deadline,
            uint256 currentBalance,
            uint256 contributorCount,
            ProjectStatus status,
            uint256 totalReleased,
            uint256 createdAt
        )
    {
        Project storage p = projects[_projectId];
        return (
            p.id, p.creator, p.name, p.description, p.goal, p.deadline,
            p.currentBalance, p.contributorCount, p.status, p.totalReleased, p.createdAt
        );
    }

    /**
     * notice: 获取项目的里程碑列表
     */
    function getMilestones(uint256 _projectId)
        public
        view
        projectExists(_projectId)
        returns (
            string[] memory descriptions,
            uint256[] memory amounts,
            uint256[] memory deadlines,
            MilestoneStatus[] memory statuses
        )
    {
        Project storage p = projects[_projectId];
        uint256 len = p.milestones.length;
        descriptions = new string[](len);
        amounts = new uint256[](len);
        deadlines = new uint256[](len);
        statuses = new MilestoneStatus[](len);

        for (uint256 i = 0; i < len; i++) {
            descriptions[i] = p.milestones[i].description;
            amounts[i] = p.milestones[i].amount;
            deadlines[i] = p.milestones[i].deadline;
            statuses[i] = p.milestones[i].status;
        }
    }

    /**
     * notice: 获取项目捐赠者列表
     */
    function getContributors(uint256 _projectId)
        public
        view
        projectExists(_projectId)
        returns (address[] memory, uint256[] memory)
    {
        uint256 len = contributorList[_projectId].length;
        address[] memory addrs = new address[](len);
        uint256[] memory amounts = new uint256[](len);

        for (uint256 i = 0; i < len; i++) {
            address contributor = contributorList[_projectId][i];
            addrs[i] = contributor;
            amounts[i] = contributions[_projectId][contributor];
        }
        return (addrs, amounts);
    }

    /**
     * notice: 获取用户的捐款金额
     */
    function getUserContribution(uint256 _projectId, address _user)
        public
        view
        returns (uint256)
    {
        return contributions[_projectId][_user];
    }

    /**
     * notice: 检查用户是否是早鸟
     */
    function checkEarlyBird(uint256 _projectId, address _user)
        public
        view
        returns (bool)
    {
        return isEarlyBird[_projectId][_user];
    }
}
