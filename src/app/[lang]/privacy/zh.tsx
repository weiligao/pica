import { ExternalLink } from "@/app/components/ExternalLink";

export function PrivacyZh() {
  return (
    <>
      <section>
        <h2>概述</h2>
        <p>这个 Pica 由一个人为自己的家庭私人运营，不向其他人提供。</p>
      </section>

      <section>
        <h2>你的个人资料</h2>
        <p>关于你，Pica 保存：</p>
        <ul>
          <li>你填写的名字，家里其他人可以看到</li>
          <li>通行密钥的公开部分和创建时间。指纹、面容和 PIN 码留在你的设备上</li>
          <li>你选择用哪种货币显示总额</li>
          <li>你在哪里登录着：到最后一次访问后 7 天为止，最长 90 天，或者到你退出登录为止</li>
          <li>你的恢复码和未使用的邀请，两者都只保存校验值，无法从中还原</li>
        </ul>
        <p>
          为防止滥用，Pica
          按网络地址统计登录尝试次数。地址会先变得无法识别，一分钟后不再使用。你可以要求运营者删除你的个人资料。
        </p>
      </section>

      <section>
        <h2>文件导入</h2>
        <p>
          <ExternalLink href="https://www.anthropic.com">Anthropic</ExternalLink>（美国）的 Claude 读取文件并发送给
          Pica。Pica 把文件与 Claude 读取的内容进行比较，只在内存中保留到发送回复为止。
        </p>
        <p>Pica 从中保存：</p>
        <ul>
          <li>银行、类型、货币和账号的最后几位，对账单上的姓名，以及你们填写的网上银行地址</li>
          <li>完整账号只保存校验值，无法从中还原</li>
          <li>余额和收支，以及银行的文字。其中较长的号码会被截短</li>
          <li>证券账户或 Säule 3a 中的投资：名称、编号、类型（包括你们自己选择的）、数量、价格、买入价和价值</li>
          <li>证券账户的买入、卖出、分红和费用：日期、数量、价格、金额、费用和税。订单号只保存为校验值</li>
          <li>养老基金、人寿保险和养老合同：价值，一年的存入、补贴和利息，以及对养老金和一次性资金的预测</li>
          <li>房贷和贷款：债务、利息、还款、手续费和期限，谁承担多少份额，以及你们自己填写的还款计划</li>
          <li>定期存款：利率和最后一天，来自对账单或由你们填写</li>
          <li>
            Claude
            读取到的收付款方和用途，以及你们自己选择的类别。还有哪些付款被标记为工作垫付、是否已报销、随哪笔工资报销，哪些异常付款被确认为没问题，以及你们为异常付款和余额设置的限度
          </li>
          <li>
            文件的类型、名称、文件夹、OneDrive
            标识和校验值，以及何时做过什么处理。文件名中可能有人名，例如租你们公寓的人
          </li>
        </ul>
        <p>家里所有能访问 Pica 的人都能看到这些信息。</p>
        <p>
          受保护 PDF 的密码由 Pica 加密保存，并记录用于什么，直到你们删除。Pica
          不向任何人显示密码，只在导入时用来打开这些文件，并且只把其中的文字发送给 Claude。
        </p>
        <p>
          只有运营者可以查看和更改 Claude 导入所用文件夹的路径。Pica 保存它直到被更改，并在每次导入时发送给 Claude。
        </p>
        <p>
          试运行时，以上内容都不会导入。为了生成报告，Pica
          保存文件的名称、标识、类型和发件方，账户的银行、类型和最后几位，以及校验值、时间段和余额，但不保存收支。只有运营者可以看到。试运行结束时或
          7 到 8 天后删除。
        </p>
      </section>

      <section>
        <h2>房产</h2>
        <p>
          关于你们的房产，Pica
          保存你们自己填写的内容：名称、类型、国家、价值、谁从何时起拥有多少份额、哪些付款属于它（也按人或公司）、物业管理公司结算单上的金额，以及你们愿意填写的地址。其中可能有不能访问
          Pica 的人的姓名。如果某人不再出现在任何地方，Pica 会删除其姓名。删除房产时，Pica
          会删除所有这些信息。家里所有能访问 Pica 的人都能看到。
        </p>
        <p>
          关于租约，Pica
          保存你们填写的内容：租客姓名、租期、租金、押金，以及你们愿意填写的电话和电子邮件。租约结束后，Pica
          会在“待核对”中询问是否可以删除电话和电子邮件，你们确认后立即删除。其余内容保留到你们删除租约或其中最后一处房产为止。所有能访问
          Pica 的人都能看到这些信息，Claude 不会得到。
        </p>
        <p>
          你们还可以为房产填写联系人，例如物业管理公司，包括名称、电话和电子邮件。它们保留到你们删除联系人或房产为止。所有能访问
          Pica 的人都能看到，Claude 不会得到。Pica 也保存你们为房产关联了哪些文件。
        </p>
      </section>

      <section>
        <h2>汇率</h2>
        <p>
          Pica 每天从<ExternalLink href="https://www.ecb.europa.eu">欧洲中央银行</ExternalLink>
          获取一次，不发送任何关于你或你的账户的信息。
        </p>
      </section>

      <section>
        <h2>退休</h2>
        <p>
          如果有人在“退休”中填写了你的信息，Pica
          会保存出生年份、退休年龄和钱要够用到几岁，以及每月的支出、医疗保险费、储蓄和养老金。家里所有人都能看到和更改。这些信息保留到有人在那里删除，或者你的个人资料被删除为止。对养老基金或保险选择按月领取还是一次性领取，保存在相应的账户中。Pica
          不保存计算结果，外部的人不会得到任何内容。
        </p>
      </section>

      <section>
        <h2>税务</h2>
        <p>
          如果有人在“税务”中填写了你的居住地，Pica
          会保存国家、州、从何时起有效，以及是否在另一个国家有住处。家里所有人都能看到并修改。这些信息会一直保存，直到有人在那里删除，或你的个人资料被删除。报税用的数字在每次访问时重新计算。外部任何人都不会收到这些信息。
        </p>
      </section>

      <section>
        <h2>指数租金的物价指数</h2>
        <p>
          Pica 每天最多一次从<ExternalLink href="https://www.bfs.admin.ch">瑞士联邦统计局</ExternalLink>和
          <ExternalLink href="https://www.bundesbank.de">德国联邦银行</ExternalLink>
          获取，不发送任何关于你、你的房产或租金的信息。
        </p>
      </section>

      <section>
        <h2>投资的类型</h2>
        <p>
          对于证券账户或 Säule 3a 中的新投资，Pica 每天向欧盟证券监管机构{" "}
          <ExternalLink href="https://registers.esma.europa.eu">ESMA</ExternalLink>{" "}
          的登记册查询一次它们包含什么。只发送投资的国际编号
          ISIN，不发送任何关于你、你的账户或金额的信息。如果你打开某个基金的介绍，justetf.com 会知道是哪个基金。
        </p>
      </section>

      <section>
        <h2>在你的浏览器中</h2>
        <p>
          如果你在“外观”中选择“浅色”或“深色”，浏览器会保存这个选择（localStorage，“theme”）。选择“自动”会删除它。它从不被传送。Pica
          不统计使用情况，只使用三个
          cookie。其中两个用于登录：“__Host-session”让你保持登录，“__Host-passkey”有效五分钟。如果你在个人资料中选择语言，“language”会记住它
          400 天。
        </p>
      </section>

      <section>
        <h2>托管</h2>
        <p>
          Pica 运行在 <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink>（美国）。Vercel
          记录每次访问的日志：IP 地址、浏览器类型、访问的地址、日期和时间。适用{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Vercel 的隐私政策</ExternalLink>。
        </p>
        <p>
          数据库位于法兰克福的 <ExternalLink href="https://neon.com">Neon</ExternalLink>。删除的数据在那里最多 6
          小时内仍可恢复。
        </p>
      </section>
    </>
  );
}
